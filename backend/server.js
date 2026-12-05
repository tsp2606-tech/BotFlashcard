import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getUserData,
  deleteUserData,
  deleteLesson,
  recordCardReview,
  recordDailyCheckin,
  createOrUpdateShare,
  getShareData
} from './db.js';
import { TelegramStudyBot } from './telegramBot.js';
import {
  verifyTelegramInitData,
  verifyStudyToken,
  isLocalRequest,
  isPlaceholderSecret
} from './telegramAuth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIST = path.resolve(__dirname, '..', 'frontend', 'dist');

// Nạp file .env từ thư mục backend hoặc root
dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const NODE_ENV = (process.env.NODE_ENV || 'development').trim();
const IS_PROD = NODE_ENV === 'production';
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const FRONTEND_URL = (process.env.FRONTEND_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

const VALID_USER_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const VALID_SHARE_CODE_RE = /^[a-f0-9]{6,32}$/i;
const VALID_HOST_RE = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/;

app.disable('x-powered-by');
app.use(cors());
// Chỉ cần giới hạn JSON nhỏ (256kb) vì file tài liệu đi qua Telegram Bot, không upload trực tiếp qua Express JSON
app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ limit: '256kb', extended: false }));

// Header bảo mật cơ bản (không đặt X-Frame-Options DENY để Telegram Mini App vẫn nhúng iframe bình thường)
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Bộ giới hạn tần suất nhẹ cho API (120 req/phút mỗi IP) chống spam / quét mã chia sẻ
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 120;
const rateBuckets = new Map();

const rateCleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateBuckets.entries()) {
    if (now >= entry.resetAt) {
      rateBuckets.delete(ip);
    }
  }
}, RATE_WINDOW_MS);
rateCleanupTimer.unref?.();

function apiRateLimit(req, res, next) {
  if (req.path === '/health') return next();
  const fwd = req.headers['x-forwarded-for'];
  const clientIp = (typeof fwd === 'string' ? fwd.split(',')[0].trim() : '')
    || req.socket?.remoteAddress
    || 'unknown';
  const now = Date.now();
  let bucket = rateBuckets.get(clientIp);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + RATE_WINDOW_MS };
    rateBuckets.set(clientIp, bucket);
  }
  bucket.count += 1;
  res.set('X-RateLimit-Limit', String(RATE_MAX_REQUESTS));
  res.set('X-RateLimit-Remaining', String(Math.max(0, RATE_MAX_REQUESTS - bucket.count)));

  if (bucket.count > RATE_MAX_REQUESTS) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.set('Retry-After', String(retryAfterSec));
    return res.status(429).json({
      error: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít giây.'
    });
  }
  return next();
}

app.use('/api', apiRateLimit);

function setStrictPrivateNoCacheHeaders(res) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  res.set('Surrogate-Control', 'no-store');
  res.set('Vary', 'X-Telegram-Init-Data, X-Study-Token, Origin');
}

function resolvePublicBaseUrl(req) {
  if (FRONTEND_URL && FRONTEND_URL.startsWith('https://')) {
    return FRONTEND_URL;
  }
  const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const safeProto = rawProto === 'https' ? 'https' : 'http';
  const rawFwdHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  if (rawFwdHost && VALID_HOST_RE.test(rawFwdHost)) {
    return `${safeProto}://${rawFwdHost}`.replace(/\/$/, '');
  }
  const rawHost = String(req.headers.host || '').trim();
  if (rawHost && VALID_HOST_RE.test(rawHost)) {
    return `${safeProto}://${rawHost}`.replace(/\/$/, '');
  }
  return FRONTEND_URL;
}

/**
 * Middleware xác thực tuyệt đối cho /api/me/*:
 * CHỈ chấp nhận chữ ký mật mã Telegram.WebApp.initData (HMAC-SHA256) và lấy userId trực tiếp từ chữ ký đó.
 * Không thể giả mạo hay đọc nhầm dữ liệu người dùng khác qua URL.
 */
function requireTelegramMiniAppAuth(req, res, next) {
  setStrictPrivateNoCacheHeaders(res);

  const initData = req.headers['x-telegram-init-data'];
  if (!initData) {
    return res.status(401).json({
      error: 'Thiếu xác thực Telegram Mini App. Vui lòng mở trực tiếp từ Bot Telegram.'
    });
  }

  const check = verifyTelegramInitData(String(initData), TELEGRAM_BOT_TOKEN);
  if (!check.ok) {
    return res.status(401).json({ error: check.reason });
  }

  req.authUserId = check.userId;
  req.authTelegramUser = check.user || null;
  req.authMethod = 'telegram_init_data';
  return next();
}

/**
 * Middleware xác thực chặt chẽ quyền truy cập dữ liệu của :userId.
 * - Khi có X-Telegram-Init-Data: bắt buộc khớp đúng userId, tuyệt đối không fallback sang studyToken.
 * - Khi đã cấu hình TELEGRAM_BOT_TOKEN thật: KHÔNG BAO GIỜ cho phép bỏ qua xác thực kể cả trên localhost.
 */
function requireStudyAuth(req, res, next) {
  setStrictPrivateNoCacheHeaders(res);

  const targetUserId = String(req.params.userId || '').trim();
  if (!targetUserId || !VALID_USER_ID_RE.test(targetUserId)) {
    return res.status(400).json({ error: 'Mã người dùng không hợp lệ.' });
  }

  const botTokenConfigured = !isPlaceholderSecret(TELEGRAM_BOT_TOKEN);
  const initData = req.headers['x-telegram-init-data'];
  const studyToken = req.headers['x-study-token'] || req.query.token;

  if (initData) {
    const check = verifyTelegramInitData(String(initData), TELEGRAM_BOT_TOKEN);
    if (!check.ok) {
      return res.status(401).json({ error: check.reason });
    }
    if (check.userId !== targetUserId) {
      return res.status(403).json({ error: 'Bạn không có quyền truy cập dữ liệu của người dùng khác.' });
    }
    req.authUserId = check.userId;
    req.authMethod = 'telegram_init_data';
    return next();
  }

  if (studyToken && botTokenConfigured) {
    if (verifyStudyToken(targetUserId, String(studyToken), TELEGRAM_BOT_TOKEN)) {
      req.authUserId = targetUserId;
      req.authMethod = 'study_token';
      return next();
    }
    return res.status(403).json({ error: 'Link ôn tập không hợp lệ hoặc đã bị chỉnh sửa.' });
  }

  // Chỉ cho phép chế độ local không token khi CHƯA cấu hình bot thật và KHÔNG chạy production
  if (!botTokenConfigured && !IS_PROD && isLocalRequest(req)) {
    req.authUserId = targetUserId;
    req.authMethod = 'demo_local';
    return next();
  }

  return res.status(401).json({
    error: 'Yêu cầu xác thực. Vui lòng mở Mini App từ Telegram hoặc dùng đúng link bot đã gửi.'
  });
}

// --- Các handler dùng chung cho cả /api/me/* và /api/study/:userId/* ---

async function handleGetStudyData(req, res) {
  try {
    const userId = req.authUserId;
    const user = await getUserData(userId);
    if (!user) {
      return res.status(404).json({ error: 'Không tìm thấy dữ liệu bài học hoặc dữ liệu đã bị xóa.' });
    }
    res.json({
      userId: user.userId,
      userName: user.userName || '',
      lessons: user.lessons || [],
      flashcards: user.allFlashcards || [],
      mcqs: user.allMCQs || [],
      srsProgress: user.srsProgress || {},
      streak: user.streak || null,
      updated_at: user.updated_at
    });
  } catch (err) {
    console.error('[API study GET]', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi tải dữ liệu học tập.' });
  }
}

async function handleCheckin(req, res) {
  try {
    const userId = req.authUserId;
    const rawDateKey = req.body?.dateKey;
    const dateKey =
      typeof rawDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDateKey.trim())
        ? rawDateKey.trim()
        : undefined;
    const streak = await recordDailyCheckin(userId, dateKey);
    if (!streak) {
      return res.status(404).json({ error: 'Không tìm thấy dữ liệu người dùng.' });
    }
    res.json({ success: true, streak });
  } catch (err) {
    console.error('[API /checkin POST]', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi điểm danh chuỗi ngày học.' });
  }
}

async function handleRecordProgress(req, res) {
  try {
    const userId = req.authUserId;
    const { cardId, isCorrect } = req.body || {};
    const cleanCardId = typeof cardId === 'string' || typeof cardId === 'number'
      ? String(cardId).trim()
      : '';
    if (!cleanCardId || cleanCardId.length > 128 || typeof isCorrect !== 'boolean') {
      return res.status(400).json({ error: 'Thiếu cardId hợp lệ hoặc isCorrect (boolean).' });
    }
    const updated = await recordCardReview(userId, cleanCardId, isCorrect);
    if (!updated?.ok) {
      if (updated?.reason === 'CARD_NOT_FOUND') {
        return res.status(404).json({ error: 'Không tìm thấy thẻ Flashcard thuộc tài khoản này.' });
      }
      return res.status(404).json({ error: 'Không tìm thấy dữ liệu người dùng.' });
    }
    res.json({
      success: true,
      cardId: updated.cardId,
      state: updated.state,
      srsProgress: updated.srsProgress
    });
  } catch (err) {
    console.error('[API /progress POST]', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi lưu tiến độ ôn tập.' });
  }
}

async function handleCreateShare(req, res) {
  try {
    const userId = req.authUserId;
    const rawLessonId = req.body?.lessonId;
    const lessonId = rawLessonId !== undefined && rawLessonId !== null
      ? String(rawLessonId).trim()
      : 'all';
    if (!lessonId || lessonId.length > 128) {
      return res.status(400).json({ error: 'Mã bài học chia sẻ không hợp lệ.' });
    }
    const share = await createOrUpdateShare(userId, lessonId);
    if (!share) {
      return res.status(404).json({ error: 'Không tìm thấy bài học để chia sẻ.' });
    }
    const baseUrl = resolvePublicBaseUrl(req);
    const shareUrl = `${baseUrl}/?share=${encodeURIComponent(share.shareCode)}`;
    res.json({
      success: true,
      shareCode: share.shareCode,
      title: share.title,
      cardCount: share.flashcards.length,
      shareUrl
    });
  } catch (err) {
    console.error('[API /share POST]', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi tạo link chia sẻ.' });
  }
}

async function handleDeleteLesson(req, res) {
  try {
    const userId = req.authUserId;
    const lessonId = String(req.params.lessonId || '').trim();
    if (!lessonId || lessonId.length > 128) {
      return res.status(400).json({ error: 'Mã bài học cần xóa không hợp lệ.' });
    }
    const updatedUser = await deleteLesson(userId, lessonId);
    if (!updatedUser) {
      return res.status(404).json({ error: 'Không tìm thấy bài học cần xóa.' });
    }
    res.json({
      success: true,
      message: 'Đã xóa bài học thành công.',
      lessons: updatedUser.lessons || [],
      flashcards: updatedUser.allFlashcards || [],
      mcqs: updatedUser.allMCQs || [],
      srsProgress: updatedUser.srsProgress || {}
    });
  } catch (err) {
    console.error('[API /lessons DELETE]', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi xóa bài học.' });
  }
}

async function handleDeleteAllUserData(req, res) {
  try {
    const userId = req.authUserId;
    const deleted = await deleteUserData(userId);
    if (!deleted) {
      return res.status(404).json({ error: 'Không có dữ liệu để xóa.' });
    }
    res.json({ success: true, message: 'Đã xóa dữ liệu bài học thành công.' });
  } catch (err) {
    console.error('[API user DELETE]', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi xóa dữ liệu.' });
  }
}

// Kiểm tra trạng thái hệ thống
app.get('/api/health', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const frontendBuilt = fs.existsSync(path.join(FRONTEND_DIST, 'index.html'));
  res.json({
    status: 'ok',
    env: NODE_ENV,
    uptimeSeconds: Math.floor(process.uptime()),
    frontendBuilt,
    botConfigured: !isPlaceholderSecret(TELEGRAM_BOT_TOKEN),
    geminiConfigured: !isPlaceholderSecret(GEMINI_API_KEY)
  });
});

// API công khai CHỈ XEM/ÔN TẬP cho link chia sẻ lớp học (?share=<code>)
app.get('/api/share/:shareCode', async (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const shareCode = String(req.params.shareCode || '').trim();
    if (!shareCode || !VALID_SHARE_CODE_RE.test(shareCode)) {
      return res.status(400).json({ error: 'Mã chia sẻ không hợp lệ.' });
    }
    const shared = await getShareData(shareCode);
    if (!shared) {
      return res.status(404).json({ error: 'Link chia sẻ không tồn tại hoặc đã hết hiệu lực.' });
    }
    res.json(shared);
  } catch (err) {
    console.error('[API /share GET]', err);
    res.status(500).json({ error: 'Lỗi máy chủ khi tải dữ liệu chia sẻ.' });
  }
});

// Khóa cứng endpoint cũ /api/study/latest (tuyệt đối không bao giờ trả dữ liệu của user khác)
app.get('/api/study/latest', (req, res) => {
  setStrictPrivateNoCacheHeaders(res);
  return res.status(403).json({
    error: 'Endpoint này đã bị vô hiệu hóa vĩnh viễn để đảm bảo cách ly dữ liệu tuyệt đối giữa các người dùng.'
  });
});

// Nhóm API định danh tuyệt đối bằng chữ ký Telegram.WebApp.initData (/api/me/*)
app.get('/api/me', requireTelegramMiniAppAuth, handleGetStudyData);
app.post('/api/me/checkin', requireTelegramMiniAppAuth, handleCheckin);
app.post('/api/me/progress', requireTelegramMiniAppAuth, handleRecordProgress);
app.post('/api/me/share', requireTelegramMiniAppAuth, handleCreateShare);
app.delete('/api/me/lessons/:lessonId', requireTelegramMiniAppAuth, handleDeleteLesson);
app.delete('/api/me', requireTelegramMiniAppAuth, handleDeleteAllUserData);

// Nhóm API theo :userId (hỗ trợ link trình duyệt ngoài có chữ ký HMAC studyToken hoặc initData khớp chính chủ)
app.get('/api/study/:userId', requireStudyAuth, handleGetStudyData);
app.post('/api/study/:userId/checkin', requireStudyAuth, handleCheckin);
app.post('/api/study/:userId/progress', requireStudyAuth, handleRecordProgress);
app.post('/api/study/:userId/share', requireStudyAuth, handleCreateShare);
app.delete('/api/study/:userId/lessons/:lessonId', requireStudyAuth, handleDeleteLesson);
app.delete('/api/study/:userId', requireStudyAuth, handleDeleteAllUserData);

// Trả về JSON 404 rõ ràng cho mọi endpoint /api/* không tồn tại
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Không tìm thấy đường dẫn API yêu cầu.' });
});

// Phục vụ trực tiếp bản build Frontend production (frontend/dist) trên cùng 1 port
const distIndexPath = path.join(FRONTEND_DIST, 'index.html');
if (fs.existsSync(distIndexPath)) {
  app.use(express.static(FRONTEND_DIST, { maxAge: '1d', index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    // Không cache index.html để Telegram WebView luôn nhận bản build mới nhất sau khi cập nhật
    res.set('Cache-Control', 'no-cache');
    res.sendFile(distIndexPath);
  });
} else {
  app.get('/', (req, res) => {
    res.send(`
      <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 40px auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
        <h2 style="color: #16a34a; margin-top: 0;">✅ Backend Server & Telegram Bot đang hoạt động!</h2>
        <p style="color: #475569; line-height: 1.6;">
          Chưa tìm thấy bản build Frontend (<code>frontend/dist</code>).
        </p>
        <div style="background: #f8fafc; border-left: 4px solid #3b82f6; padding: 12px 16px; margin: 16px 0; border-radius: 4px;">
          <p style="margin: 0; font-weight: 600; color: #1e293b;">📖 Để phục vụ Mini App trực tiếp trên cổng ${PORT}:</p>
          <p style="margin: 8px 0 0 0; color: #475569;">Chạy lệnh: <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">cd frontend && npm run build</code> rồi khởi động lại server.</p>
        </div>
      </div>
    `);
  });
}

// Middleware bắt lỗi JSON sai cú pháp hoặc lỗi không mong muốn (luôn trả JSON sạch, không lộ stack trace)
app.use((err, req, res, next) => {
  if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({ error: 'Dữ liệu JSON gửi lên không đúng cú pháp.' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Dung lượng dữ liệu gửi lên vượt quá giới hạn cho phép.' });
  }
  console.error('[Express Unhandled Error]', err);
  if (res.headersSent) return next(err);
  return res.status(500).json({ error: 'Đã xảy ra lỗi nội bộ máy chủ.' });
});

// Khởi chạy server
let activeBot = null;
const server = app.listen(PORT, () => {
  const hasDist = fs.existsSync(distIndexPath);
  console.log(`[StudyBackend Server] Đang chạy tại http://localhost:${PORT} (env=${NODE_ENV}, frontendDist=${hasDist ? 'ON' : 'OFF'})`);

  if (!isPlaceholderSecret(TELEGRAM_BOT_TOKEN)) {
    activeBot = new TelegramStudyBot(TELEGRAM_BOT_TOKEN, GEMINI_API_KEY, FRONTEND_URL);
    activeBot.startPolling().catch((err) => console.error('[Bot Start Error]', err));
  } else {
    console.warn('[Telegram Bot] Chưa cấu hình TELEGRAM_BOT_TOKEN trong .env');
  }
});

// Tắt tiến trình gọn gàng khi nhấn Ctrl+C hoặc nhận SIGTERM
function shutdownGracefully(signal) {
  console.log(`[StudyBackend Server] Đang dừng hệ thống (${signal})...`);
  if (activeBot) {
    activeBot.stop();
  }
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref?.();
}

process.on('SIGINT', () => shutdownGracefully('SIGINT'));
process.on('SIGTERM', () => shutdownGracefully('SIGTERM'));
