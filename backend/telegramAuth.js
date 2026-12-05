import crypto from 'node:crypto';

const PLACEHOLDER_SECRETS = new Set([
  '',
  'YOUR_TELEGRAM_BOT_TOKEN_HERE',
  'YOUR_TELEGRAM_BOT_TOKEN',
  'REPLACE_TELEGRAM_BOT_TOKEN',
  'YOUR_GEMINI_API_KEY_HERE',
  'YOUR_GEMINI_API_KEY',
  'REPLACE_WITH_YOUR_GEMINI_API_KEY'
]);

export function isPlaceholderSecret(value) {
  return !value || PLACEHOLDER_SECRETS.has(String(value).trim());
}

/**
 * Xác thực chuỗi Telegram.WebApp.initData theo chuẩn HMAC-SHA256 của Telegram Mini Apps.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function verifyTelegramInitData(initData, botToken, maxAgeSeconds = 86400) {
  if (!initData || typeof initData !== 'string') {
    return { ok: false, reason: 'Thiếu dữ liệu initData từ Telegram' };
  }
  if (isPlaceholderSecret(botToken)) {
    return { ok: false, reason: 'Bot token chưa được cấu hình trên máy chủ' };
  }

  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) {
      return { ok: false, reason: 'Thiếu chữ ký hash trong initData' };
    }

    const authDate = Number(params.get('auth_date') || 0);
    if (!Number.isFinite(authDate) || authDate <= 0) {
      return { ok: false, reason: 'auth_date không hợp lệ' };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (maxAgeSeconds > 0 && nowSec - authDate > maxAgeSeconds) {
      return { ok: false, reason: 'Phiên Telegram Mini App đã hết hạn, vui lòng mở lại' };
    }

    params.delete('hash');
    const dataCheckString = Array.from(params.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');

    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(botToken)
      .digest();

    const computedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    const hashBuf = Buffer.from(hash, 'hex');
    const computedBuf = Buffer.from(computedHash, 'hex');
    if (hashBuf.length !== computedBuf.length || !crypto.timingSafeEqual(hashBuf, computedBuf)) {
      return { ok: false, reason: 'Chữ ký Telegram initData không hợp lệ' };
    }

    const userRaw = params.get('user');
    const user = userRaw ? JSON.parse(userRaw) : null;
    if (!user?.id) {
      return { ok: false, reason: 'Không tìm thấy thông tin người dùng Telegram' };
    }

    return { ok: true, userId: String(user.id), user };
  } catch (err) {
    return { ok: false, reason: `Lỗi giải mã initData: ${err.message}` };
  }
}

/**
 * Tạo chữ ký HMAC ngắn gọn cho link ôn tập ngoài trình duyệt (?user=...&token=...)
 * giúp người dùng mở link do bot gửi trên Chrome/Safari vẫn an toàn mà không lộ bài của người khác.
 */
export function createStudyToken(userId, botToken) {
  if (!userId || isPlaceholderSecret(botToken)) return '';
  return crypto
    .createHmac('sha256', botToken)
    .update(`study_link:${String(userId)}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyStudyToken(userId, token, botToken) {
  if (!userId || !token || isPlaceholderSecret(botToken)) return false;
  const expected = createStudyToken(userId, botToken);
  if (!expected) return false;

  const actualBuf = Buffer.from(String(token), 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Kiểm tra request có xuất phát trực tiếp từ máy local (không đi qua proxy/ngrok ngoài Internet).
 */
function isLoopbackAddress(addr) {
  const ip = String(addr || '').trim().toLowerCase();
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function extractHostname(hostHeader) {
  const raw = String(hostHeader || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw.startsWith('[')) {
    const end = raw.indexOf(']');
    return end > 0 ? raw.slice(1, end) : raw;
  }
  return raw.split(':')[0];
}

export function isLocalRequest(req) {
  // Nếu có header proxy (ngrok, Cloudflare, Nginx...) -> chỉ coi là local khi cả forwarded host và client IP đều là loopback
  const fwdHostHeader = req.headers['x-forwarded-host'];
  const fwdForHeader = req.headers['x-forwarded-for'];
  if (fwdHostHeader) {
    const fwdHost = extractHostname(String(fwdHostHeader).split(',')[0]);
    if (fwdHost !== 'localhost' && fwdHost !== '127.0.0.1' && fwdHost !== '::1') {
      return false;
    }
  }
  if (fwdForHeader) {
    const firstForwardedIp = String(fwdForHeader).split(',')[0].trim();
    if (!isLoopbackAddress(firstForwardedIp)) {
      return false;
    }
  }

  const host = extractHostname(req.headers.host);
  const ip = String(req.socket?.remoteAddress || '');
  const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  return isLoopbackAddress(ip) && isLocalHost;
}
