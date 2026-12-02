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
  getShareData,
  readDB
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
const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PROD = NODE_ENV === 'production';
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const FRONTEND_URL = (process.env.FRONTEND_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ limit: '20mb', extended: true }));

function resolvePublicBaseUrl(req) {
  if (FRONTEND_URL && FRONTEND_URL.startsWith('https://')) {
    return FRONTEND_URL;
  }
  const fwdProto = req.headers['x-forwarded-proto'];
  const fwdHost = req.headers['x-forwarded-host'];
  if (fwdHost) {
    return `${fwdProto || 'https'}://${fwdHost}`.replace(/\/$/, '');
  }
  const host = req.headers.host;
  if (host) {
    return `${req.protocol || 'http'}://${host}`.replace(/\/$/, '');
  }
  return FRONTEND_URL;
}

/**
 * Middleware xác thực quyền truy cập dữ liệu của :userId.
 */
function requireStudyAuth(req, res, next) {
  const targetUserId = String(req.params.userId || '').trim();
  if (!targetUserId) {
    return res.status(400).json({ error: 'Thiếu mã người dùng.' });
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

  if (!IS_PROD && isLocalRequest(req)) {
    req.authUserId = targetUserId;
    req.authMethod = 'local_dev';
    return next();
  }

  if (!botTokenConfigured && isLocalRequest(req)) {
    req.authUserId = targetUserId;
    req.authMethod = 'demo_local';
    return next();
  }

  return res.status(401).json({
    error: 'Yêu cầu xác thực. Vui lòng mở Mini App từ Telegram hoặc dùng đúng link bot đã gửi.'
  });
}

// Kiểm tra trạng thái hệ thống
app.get('/api/health', (req, res) => {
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
  try {
    const shareCode = String(req.params.shareCode || '').trim();
    if (!shareCode) {
      return res.status(400).json({ error: 'Thiếu mã chia sẻ.' });
    }
    const shared = await getShareData(shareCode);
    if (!shared) {
      return res.status(404).json({ error: 'Link chia sẻ không tồn tại hoặc đã hết hiệu lực.' });
    }
    res.json(shared);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API lấy dữ liệu học tập của user mới nhất — CHỈ bật cho localhost khi dev
app.get('/api/study/latest', async (req, res) => {
  if (IS_PROD || !isLocalRequest(req)) {
    return res.status(403).json({
      error: 'Endpoint này bị tắt trên môi trường công khai để bảo vệ quyền riêng tư người học.'
    });
  }

  try {
    const db = await readDB();
    const users = Object.values(db.users || {});
    if (users.length === 0) {
      return res.status(404).json({ error: 'Chưa có dữ liệu bài học nào.' });
    }
    users.sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0));
    const latestUser = users[0];
    res.json({
      userId: latestUser.userId,
      lessons: latestUser.lessons || [],
      flashcards: latestUser.allFlashcards || [],
      mcqs: latestUser.allMCQs || [],
      srsProgress: latestUser.srsProgress || {},
      streak: latestUser.streak || null,
      updated_at: latestUser.updated_at
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API lấy dữ liệu học tập theo userId
app.get('/api/study/:userId', requireStudyAuth, async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await getUserData(userId);
    if (!user) {
      return res.status(404).json({ error: 'Không tìm thấy dữ liệu bài học hoặc dữ liệu đã bị xóa.' });
    }
    res.json({
      userId: user.userId,
      lessons: user.lessons || [],
      flashcards: user.allFlashcards || [],
      mcqs: user.allMCQs || [],
      srsProgress: user.srsProgress || {},
      streak: user.streak || null,
      updated_at: user.updated_at
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API điểm danh chuỗi ngày học liên tiếp (Daily Streak)
app.post('/api/study/:userId/checkin', requireStudyAuth, async (req, res) => {
  try {
    const { userId } = req.params;
    const dateKey = req.body?.dateKey;
    const streak = await recordDailyCheckin(userId, dateKey);
    if (!streak) {
      return res.status(404).json({ error: 'Không tìm thấy dữ liệu người dùng.' });
    }
    res.json({ success: true, streak });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API ghi nhận kết quả ôn 1 thẻ (SRS - Lặp lại ngắt quãng)
app.post('/api/study/:userId/progress', requireStudyAuth, async (req, res) => {
  try {
    const { userId } = req.params;
    const { cardId, isCorrect } = req.body || {};
    if (!cardId || typeof isCorrect !== 'boolean') {
      return res.status(400).json({ error: 'Thiếu cardId hoặc isCorrect (boolean).' });
    }
    const updated = await recordCardReview(userId, cardId, isCorrect);
    if (!updated) {
      return res.status(404).json({ error: 'Không tìm thấy dữ liệu người dùng.' });
    }
    res.json({ success: true, ...updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API tạo link chia sẻ chế độ chỉ-xem cho cả lớp/nhóm học
app.post('/api/study/:userId/share', requireStudyAuth, async (req, res) => {
  try {
    const { userId } = req.params;
    const lessonId = req.body?.lessonId ? String(req.body.lessonId) : 'all';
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
    res.status(500).json({ error: err.message });
  }
});

// API xóa riêng 1 bài học
app.delete('/api/study/:userId/lessons/:lessonId', requireStudyAuth, async (req, res) => {
  try {
    const { userId, lessonId } = req.params;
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
    res.status(500).json({ error: err.message });
  }
});

// API xóa toàn bộ dữ liệu học tập của user
app.delete('/api/study/:userId', requireStudyAuth, async (req, res) => {
  try {
    const { userId } = req.params;
    const deleted = await deleteUserData(userId);
    if (!deleted) {
      return res.status(404).json({ error: 'Không có dữ liệu để xóa.' });
    }
    res.json({ success: true, message: 'Đã xóa dữ liệu bài học thành công.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Phục vụ trực tiếp bản build Frontend production (frontend/dist) trên cùng 1 port
const distIndexPath = path.join(FRONTEND_DIST, 'index.html');
if (fs.existsSync(distIndexPath)) {
  app.use(express.static(FRONTEND_DIST, { maxAge: '1d', index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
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

// Khởi chạy server
app.listen(PORT, () => {
  const hasDist = fs.existsSync(distIndexPath);
  console.log(`[StudyBackend Server] Đang chạy tại http://localhost:${PORT} (env=${NODE_ENV}, frontendDist=${hasDist ? 'ON' : 'OFF'})`);

  if (!isPlaceholderSecret(TELEGRAM_BOT_TOKEN)) {
    const bot = new TelegramStudyBot(TELEGRAM_BOT_TOKEN, GEMINI_API_KEY, FRONTEND_URL);
    bot.startPolling().catch((err) => console.error('[Bot Start Error]', err));
  } else {
    console.warn('[Telegram Bot] Chưa cấu hình TELEGRAM_BOT_TOKEN trong .env');
  }
});
