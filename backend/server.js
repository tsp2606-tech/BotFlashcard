import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getUserData, deleteUserData, readDB } from './db.js';
import { TelegramStudyBot } from './telegramBot.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Nạp file .env từ thư mục backend hoặc root
dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config();
const app = express();
const PORT = process.env.PORT || 5000;
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ limit: '20mb', extended: true }));

// Trang thông báo trạng thái Backend
app.get('/', (req, res) => {
  res.send(`
    <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 40px auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
      <h2 style="color: #16a34a; margin-top: 0;">✅ Backend Server & Telegram Bot đang hoạt động!</h2>
      <p style="color: #475569; line-height: 1.6;">
        Đây là <b>Máy chủ API ngầm (Port 5000)</b> phụ trách gọi Google Gemini AI và chạy Telegram Bot.
      </p>
      <div style="background: #f8fafc; border-left: 4px solid #3b82f6; padding: 12px 16px; margin: 16px 0; border-radius: 4px;">
        <p style="margin: 0; font-weight: 600; color: #1e293b;">📖 Giao diện ôn tập (Flashcard & Trắc nghiệm) nằm ở Frontend (Port 3000):</p>
        <p style="margin: 8px 0 0 0; color: #475569;">Để mở web học bài, hãy mở một cửa sổ Terminal mới và chạy lệnh: <br/><code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">cd frontend && npm run dev</code></p>
      </div>
      <p style="color: #64748b; font-size: 14px;">Sau đó bấm vào đường link mà bot Telegram gửi cho bạn để bắt đầu học.</p>
    </div>
  `);
});

// API lấy dữ liệu học tập của user mới nhất (khi mở localhost:3000 không có query ?user=...)
app.get('/api/study/latest', async (req, res) => {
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
      updated_at: latestUser.updated_at
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API lấy dữ liệu học tập của client theo userId
app.get('/api/study/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await getUserData(userId);
    if (!user) {
      return res.status(404).json({ error: 'Không tìm thấy dữ liệu bài học hoặc link đã bị xóa.' });
    }
    res.json({
      userId: user.userId,
      lessons: user.lessons || [],
      flashcards: user.allFlashcards || [],
      mcqs: user.allMCQs || [],
      updated_at: user.updated_at
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API xóa dữ liệu học tập
app.delete('/api/study/:userId', async (req, res) => {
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

// Khởi chạy server
app.listen(PORT, () => {
  console.log(`[StudyBackend Server] Đang chạy tại http://localhost:${PORT}`);

  // Khởi động Telegram Bot Polling nếu có Token
  if (TELEGRAM_BOT_TOKEN && TELEGRAM_BOT_TOKEN !== 'REPLACE_TELEGRAM_BOT_TOKEN') {
    const bot = new TelegramStudyBot(TELEGRAM_BOT_TOKEN, GEMINI_API_KEY, FRONTEND_URL);
    bot.startPolling().catch((err) => console.error('[Bot Start Error]', err));
  } else {
    console.warn('[Telegram Bot] Chưa cấu hình TELEGRAM_BOT_TOKEN trong .env');
  }
});
