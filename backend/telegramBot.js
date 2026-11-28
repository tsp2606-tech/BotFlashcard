import { analyzeWithGemini } from './geminiService.js';
import { appendStudyMaterial, deleteUserData, getUserData } from './db.js';

export class TelegramStudyBot {
  constructor(token, geminiApiKey, frontendBaseUrl) {
    this.token = token;
    this.geminiApiKey = geminiApiKey;
    this.frontendBaseUrl = frontendBaseUrl.replace(/\/$/, '');
    this.offset = 0;
    this.isRunning = false;
  }

  async sendRequest(method, payload) {
    const url = `https://api.telegram.org/bot${this.token}/${method}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return await res.json();
  }

  async getFile(fileId) {
    const fileInfo = await this.sendRequest('getFile', { file_id: fileId });
    if (!fileInfo.ok || !fileInfo.result?.file_path) {
      throw new Error('Không thể lấy thông tin file từ Telegram');
    }
    const downloadUrl = `https://api.telegram.org/file/bot${this.token}/${fileInfo.result.file_path}`;
    const res = await fetch(downloadUrl);
    const arrayBuffer = await res.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async sendMessage(chatId, text, extra = {}) {
    return await this.sendRequest('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      ...extra
    });
  }

  getStudyLink(userId) {
    return `${this.frontendBaseUrl}/?user=${userId}`;
  }

  // Đăng ký danh sách Menu Commands chính thức cho Telegram
  async registerBotCommands() {
    try {
      await this.sendRequest('setMyCommands', {
        commands: [
          { command: 'app', description: 'Mở Mini App ôn tập & làm bài' },
          { command: 'thongke', description: 'Xem tổng số bài, flashcard & trắc nghiệm' },
          { command: 'xoa', description: 'Xóa toàn bộ dữ liệu & làm mới Mini App' },
          { command: 'help', description: 'Xem hướng dẫn sử dụng bot' }
        ]
      });
      console.log('[Telegram Bot] Đã đăng ký Menu Commands thành công.');
    } catch (e) {
      console.warn('[Telegram Bot] Lỗi đăng ký commands:', e.message);
    }
  }

  async handleUpdate(update) {
    const msg = update.message;
    if (!msg || !msg.chat) return;

    const chatId = msg.chat.id;
    const userId = String(msg.from?.id || chatId);
    const text = msg.text?.trim() || '';
    const studyLink = this.getStudyLink(userId);

    // 1. Lệnh /xoa hoặc /clear hoặc /reset
    if (text === '/xoa' || text === '/clear' || text === '/reset' || text.toLowerCase() === 'xóa' || text.toLowerCase() === 'xoa') {
      const deleted = await deleteUserData(userId);
      if (deleted) {
        await this.sendMessage(
          chatId,
          `🗑️ <b>Đã dọn dẹp sạch sẽ toàn bộ dữ liệu!</b>\n\nToàn bộ bài học, flashcard và câu hỏi trắc nghiệm của bạn trong Mini App đã được xóa hoàn toàn. Khi bạn gửi file mới, Mini App sẽ bắt đầu lại từ đầu.`
        );
      } else {
        await this.sendMessage(chatId, `ℹ️ Bạn hiện chưa có dữ liệu nào trong Mini App để xóa.`);
      }
      return;
    }

    // 2. Lệnh /thongke hoặc /status
    if (text === '/thongke' || text === '/status' || text === '/info') {
      const user = await getUserData(userId);
      if (!user || (!user.allFlashcards?.length && !user.allMCQs?.length)) {
        await this.sendMessage(
          chatId,
          `📊 <b>Báo Cáo Tiến Độ:</b>\n\nBạn chưa nạp bài giảng nào. Hãy gửi file ghi âm, ảnh chụp bài hoặc PDF để bắt đầu học nhé!`
        );
      } else {
        await this.sendMessage(
          chatId,
          `📊 <b>Thống Kê Kho Học Liệu Của Bạn:</b>\n\n• Số bài học đã nạp: <b>${user.lessons?.length || 0} bài</b>\n• Tổng số Flashcard: <b>${user.allFlashcards?.length || 0} thẻ</b>\n• Tổng số câu Trắc nghiệm: <b>${user.allMCQs?.length || 0} câu</b>\n• Cập nhật gần nhất: <i>${new Date(user.updated_at).toLocaleString('vi-VN')}</i>\n\n👇 <i>Chạm vào nút bên dưới để mở Mini App và tiếp tục ôn luyện:</i>`,
          {
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: '📖 MỞ MINI APP ÔN TẬP',
                    web_app: { url: studyLink }
                  }
                ]
              ]
            }
          }
        );
      }
      return;
    }

    // 3. Lệnh /help hoặc /huongdan
    if (text === '/help' || text === '/huongdan') {
      await this.sendMessage(
        chatId,
        `💡 <b>HƯỚNG DẪN SỬ DỤNG TRỢ LÝ HỌC TẬP AI</b>\n\n` +
        `1️⃣ <b>Gửi tài liệu:</b> Gửi trực tiếp file ghi âm bài giảng (MP3/M4A), ảnh bài tập/bảng (JPG/PNG), hoặc tài liệu (PDF).\n` +
        `2️⃣ <b>Xử lý tự động:</b> Google Gemini AI sẽ trích xuất nội dung, làm tóm tắt, sinh thẻ Flashcard và câu hỏi Trắc nghiệm.\n` +
        `3️⃣ <b>Học trên Mini App:</b> Chạm vào nút <b>[📖 MỞ MINI APP ÔN TẬP]</b> để lật thẻ và làm bài trực tiếp trong Telegram mà không cần link ngoài.\n\n` +
        `📌 <b>Các lệnh điều khiển:</b>\n` +
        `• <b>/app</b> : Mở Mini App học tập\n` +
        `• <b>/thongke</b> : Xem số lượng thẻ và câu hỏi đang có\n` +
        `• <b>/xoa</b> : Xóa sạch toàn bộ dữ liệu bài học\n` +
        `• <b>/help</b> : Xem lại hướng dẫn này`
      );
      return;
    }

    // 4. Lệnh /start hoặc /app
    if (text.startsWith('/start') || text === '/app' || text === '/on') {
      const user = await getUserData(userId);

      if (user && (user.allFlashcards?.length > 0 || user.allMCQs?.length > 0)) {
        await this.sendMessage(
          chatId,
          `👋 <b>Chào mừng bạn trở lại!</b>\n\nBạn đang có <b>${user.allFlashcards?.length || 0} thẻ Flashcard</b> và <b>${user.allMCQs?.length || 0} câu Trắc nghiệm</b>.\n\n👇 <i>Chạm vào nút bên dưới để mở Mini App học tập trực tiếp:</i>`,
          {
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: '🚀 MỞ MINI APP ÔN TẬP',
                    web_app: { url: studyLink }
                  }
                ]
              ]
            }
          }
        );
      } else {
        await this.sendMessage(
          chatId,
          `👋 <b>Chào mừng bạn đến với Trợ Lý Ôn Tập AI!</b>\n\n👉 Hãy gửi cho bot:\n• File ghi âm bài giảng (MP3, M4A, WAV)\n• Ảnh chụp bảng / bài tập (JPG, PNG)\n• Tài liệu hoặc slide (PDF)\n\nGemini AI sẽ tự động phân tích và tạo Mini App ôn tập trực tiếp cho bạn!\n\n<i>Gõ /help để xem danh sách lệnh, hoặc /xoa để dọn dẹp dữ liệu.</i>`
        );
      }
      return;
    }

    // 5. Xử lý file đính kèm (Ảnh, Âm thanh, Tài liệu PDF)
    const photo = Array.isArray(msg.photo) ? msg.photo.at(-1) : null;
    const file = msg.voice ?? msg.audio ?? msg.document ?? photo;

    if (!file) {
      await this.sendMessage(
        chatId,
        `Vui lòng gửi file bài giảng, ảnh bảng hoặc ghi âm. Hoặc gõ <b>/app</b> để mở Mini App, <b>/help</b> để xem hướng dẫn.`
      );
      return;
    }

    let mime = 'application/pdf';
    if (msg.voice) mime = msg.voice.mime_type || 'audio/ogg';
    else if (msg.audio) mime = msg.audio.mime_type || 'audio/mp3';
    else if (photo) mime = 'image/jpeg';
    else if (msg.document) mime = msg.document.mime_type || 'application/pdf';

    await this.sendMessage(chatId, `⏳ <b>Đang tải file và gọi Google Gemini phân tích bài học...</b>`);

    try {
      const buffer = await this.getFile(file.file_id);
      const studyMaterial = await analyzeWithGemini(buffer, mime, this.geminiApiKey);

      const lessonEntry = {
        lesson_id: 'l_' + Date.now(),
        title: studyMaterial.title || 'Bài học mới',
        created_at: new Date().toISOString(),
        flashcards: studyMaterial.flashcards || [],
        mcqs: studyMaterial.mcqs || [],
        summary: studyMaterial.summary || []
      };

      await appendStudyMaterial(userId, lessonEntry);

      await this.sendMessage(
        chatId,
        `✅ <b>Đã phân tích xong bài học!</b>\n\n` +
        `📚 <b>Chủ đề:</b> ${lessonEntry.title}\n` +
        `✨ Đã tạo: <b>${lessonEntry.flashcards.length} Flashcard</b> & <b>${lessonEntry.mcqs.length} Trắc nghiệm</b>.\n\n` +
        `👇 <i>Chạm vào nút bên dưới để mở Mini App và bắt đầu học trực tiếp:</i>`,
        {
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: '📖 MỞ MINI APP ÔN TẬP',
                  web_app: { url: studyLink }
                }
              ]
            ]
          }
        }
      );
    } catch (err) {
      await this.sendMessage(chatId, `❌ <b>Lỗi khi xử lý bài giảng:</b> ${err.message}`);
    }
  }

  async startPolling() {
    this.isRunning = true;
    console.log('[Telegram Bot] Bắt đầu lắng nghe tin nhắn...');
    await this.registerBotCommands();

    while (this.isRunning) {
      try {
        const updates = await this.sendRequest('getUpdates', {
          offset: this.offset,
          timeout: 25
        });

        if (updates.ok && Array.isArray(updates.result)) {
          for (const u of updates.result) {
            this.offset = u.update_id + 1;
            await this.handleUpdate(u);
          }
        }
      } catch (e) {
        console.error('[Telegram Bot Error]', e.message);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }

  stop() {
    this.isRunning = false;
  }
}
