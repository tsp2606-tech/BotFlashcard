import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendStudyMaterial, deleteUserData } from './db.js';
import { createStudyToken } from './telegramAuth.js';
import { TelegramStudyBot } from './telegramBot.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 5199;
const BOT_TOKEN = '123456789:test_bot_token_for_isolation_check';
const USER_A = '1000001';
const USER_B = '2000002';

function makeSignedTelegramInitData(userObj, botToken) {
  const authDate = String(Math.floor(Date.now() / 1000));
  const params = new URLSearchParams();
  params.set('auth_date', authDate);
  params.set('query_id', 'AAHdF6IQAAAAAN0XohDhrOrc');
  params.set('user', JSON.stringify(userObj));

  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

await deleteUserData(USER_A);
await deleteUserData(USER_B);
await appendStudyMaterial(
  USER_A,
  {
    lesson_id: 'l_a_1',
    title: 'Bai bi mat cua A',
    created_at: new Date().toISOString(),
    flashcards: [{ id: 'c_a_1', front: 'Q_A', back: 'A_A' }],
    mcqs: [],
    summary: []
  },
  'User A'
);

// Cố tình chạy với NODE_ENV=development nhưng có BOT_TOKEN thật để chứng minh vẫn khóa tuyệt đối
const child = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
  cwd: __dirname,
  env: {
    ...process.env,
    PORT: String(PORT),
    NODE_ENV: 'development',
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    GEMINI_API_KEY: 'YOUR_GEMINI_API_KEY_HERE'
  },
  stdio: ['ignore', 'pipe', 'pipe']
});

async function waitReady() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/api/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Server did not start in time');
}

try {
  await waitReady();
  const base = `http://127.0.0.1:${PORT}`;
  const tokenA = createStudyToken(USER_A, BOT_TOKEN);
  const tokenB = createStudyToken(USER_B, BOT_TOKEN);
  const initDataA = makeSignedTelegramInitData({ id: Number(USER_A), first_name: 'User A' }, BOT_TOKEN);
  const initDataB = makeSignedTelegramInitData({ id: Number(USER_B), first_name: 'User B' }, BOT_TOKEN);

  // 1. User A gọi /api/me bằng chữ ký Telegram initData -> thấy bài của A
  const meA = await fetch(`${base}/api/me`, {
    headers: { 'X-Telegram-Init-Data': initDataA }
  });
  assert.equal(meA.status, 200);
  assert.match(meA.headers.get('cache-control') || '', /no-store/);
  const meDataA = await meA.json();
  assert.equal(meDataA.userId, USER_A);
  assert.equal(meDataA.lessons[0]?.title, 'Bai bi mat cua A');

  // 2. User B gọi /api/me bằng chữ ký Telegram initData của B -> 404 (tuyệt đối KHÔNG thấy bài của A!)
  const meB = await fetch(`${base}/api/me`, {
    headers: { 'X-Telegram-Init-Data': initDataB }
  });
  assert.equal(meB.status, 404);

  // 3. User B có trong tay cả initData của B VÀ token của A, cố gọi /api/study/A -> PHẢI 403!
  const crossInitAndToken = await fetch(`${base}/api/study/${USER_A}`, {
    headers: {
      'X-Telegram-Init-Data': initDataB,
      'X-Study-Token': tokenA
    }
  });
  assert.equal(crossInitAndToken.status, 403);

  // 4. User A mở link trình duyệt ngoài có X-Study-Token hợp lệ -> 200
  const resA = await fetch(`${base}/api/study/${USER_A}`, {
    headers: { 'X-Study-Token': tokenA }
  });
  assert.equal(resA.status, 200);

  // 5. User B gọi /api/study/B bằng token của B -> 404 (không rơi về bài của A)
  const resB = await fetch(`${base}/api/study/${USER_B}`, {
    headers: { 'X-Study-Token': tokenB }
  });
  assert.equal(resB.status, 404);

  // 6. User B dùng token của B gọi sang /api/study/A -> 403
  const resCross = await fetch(`${base}/api/study/${USER_A}`, {
    headers: { 'X-Study-Token': tokenB }
  });
  assert.equal(resCross.status, 403);

  // 7. Gọi không có token ngay cả trên localhost khi NODE_ENV=development (có BOT_TOKEN thật) -> PHẢI 401!
  const resNoAuth = await fetch(`${base}/api/study/${USER_A}`);
  assert.equal(resNoAuth.status, 401);

  // 8. /api/study/latest bị khóa vĩnh viễn -> 403
  const resLatest = await fetch(`${base}/api/study/latest`);
  assert.equal(resLatest.status, 403);

  // 9. Kiểm tra nút Mini App cá nhân trong Telegram Bot KHÔNG BAO GIỜ nhúng ?user= hay ?token=
  const bot = new TelegramStudyBot(BOT_TOKEN, 'YOUR_GEMINI_API_KEY_HERE', 'https://example.ngrok-free.dev');
  const personalMarkup = bot.createPersonalMiniAppMarkup();
  const webAppUrl = personalMarkup?.reply_markup?.inline_keyboard?.[0]?.[0]?.web_app?.url || '';
  assert.equal(webAppUrl, 'https://example.ngrok-free.dev');
  assert.ok(!webAppUrl.includes('user=') && !webAppUrl.includes('token='));

  console.log('PASS: All 9 strict multi-user isolation assertions passed.');
} finally {
  child.kill();
  await deleteUserData(USER_A);
  await deleteUserData(USER_B);
}
