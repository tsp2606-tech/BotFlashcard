import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getUserData, deleteUserData } from './db.js';
import { TelegramStudyBot } from './telegramBot.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 5000;
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

app.use(cors());
app.use(express.json());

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
