import { analyzeWithGemini } from './geminiService.js';
import {
  appendStudyMaterial,
  deleteUserData,
  getUserData,
  updateUserProfile,
  createOrUpdateShare,
  getUsersWithDueCards,
  markUserReminded,
  setUserReminderPreference
} from './db.js';
import { createStudyToken } from './telegramAuth.js';

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export class TelegramStudyBot {
  constructor(token, geminiApiKey, frontendBaseUrl) {
    this.token = token;
    this.geminiApiKey = geminiApiKey;
    this.frontendBaseUrl = frontendBaseUrl.replace(/\/$/, '');
    this.offset = 0;
    this.isRunning = false;
    this.reminderTimer = null;
    this.initialReminderTimer = null;
    // Giới hạn số tác vụ gọi Gemini đồng thời để tránh tự gây quá tải 429/503
    this.maxConcurrentAnalyses = 3;
    this.activeAnalyses = 0;
    this.analysisQueue = [];
  }

  enqueueAnalysis(taskFn) {
    return new Promise((resolve, reject) => {
      const runNext = () => {
        this.activeAnalyses += 1;
        Promise.resolve()
          .then(taskFn)
          .then(resolve, reject)
          .finally(() => {
            this.activeAnalyses -= 1;
            const nextJob = this.analysisQueue.shift();
            if (nextJob) nextJob();
          });
      };

      if (this.activeAnalyses < this.maxConcurrentAnalyses) {
        runNext();
      } else {
        this.analysisQueue.push(runNext);
      }
    });
  }

  async sendRequest(method, payload) {
    const url = `https://api.telegram.org/bot${this.token}/${method}`;
    const timeoutMs = method === 'getUpdates' ? 35000 : 20000;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs)
    });
    return await res.json();
  }

  async getFile(fileId) {
    const fileInfo = await this.sendRequest('getFile', { file_id: fileId });
    if (!fileInfo.ok || !fileInfo.result?.file_path) {
      throw new Error('Không thể lấy thông tin file từ Telegram');
    }
    const downloadUrl = `https://api.telegram.org/file/bot${this.token}/${fileInfo.result.file_path}`;
    const res = await fetch(downloadUrl, {
      signal: AbortSignal.timeout(60000)
    });
    if (!res.ok) {
      throw new Error(`Không thể tải file từ máy chủ Telegram (HTTP ${res.status})`);
    }
    const arrayBuffer = await res.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async sendMessage(chatId, text, extra = {}) {
    const payload = {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      ...extra
    };
    const res = await this.sendRequest('sendMessage', payload);
    if (!res.ok) {
      console.warn('[Telegram sendMessage fallback]', res.description);
      return await this.sendRequest('sendMessage', {
        chat_id: chatId,
        text: text.replace(/<[^>]+>/g, ''),
        ...extra
      });
    }
    return res;
  }

  async editMessageText(chatId, messageId, text, extra = {}) {
    if (!messageId) return null;
    try {
      const res = await this.sendRequest('editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        text,
        parse_mode: 'HTML',
        ...extra
      });
      if (!res.ok && !String(res.description || '').includes('message is not modified')) {
        console.warn('[Telegram editMessageText]', res.description);
      }
      return res;
    } catch (err) {
      console.warn('[Telegram editMessageText error]', err.message);
      return null;
    }
  }

  getTelegramDisplayName(from) {
    if (!from) return '';
    const fullName = [from.first_name, from.last_name].filter(Boolean).join(' ').trim();
    if (fullName) return fullName;
    if (from.username) return `@${from.username}`;
    return '';
  }

  getMiniAppBaseUrl() {
    return this.frontendBaseUrl;
  }

  getStudyLink(userId, displayName = '') {
    const token = createStudyToken(userId, this.token);
    const params = new URLSearchParams();
    params.set('user', String(userId));
    if (token) params.set('token', token);
    if (displayName) params.set('name', displayName);
    return `${this.frontendBaseUrl}/?${params.toString()}`;
  }

  getShareLink(shareCode) {
    return `${this.frontendBaseUrl}/?share=${encodeURIComponent(shareCode)}`;
  }

  /**
   * Tạo nút Mini App cá nhân:
   * Luôn trỏ về URL gốc sạch (KHÔNG nhúng ?user=&token=) để Telegram tự ký initData theo đúng người bấm nút.
   * Kể cả khi tin nhắn bị chuyển tiếp sang người khác, người nhận chỉ thấy dữ liệu của chính họ.
   */
  createPersonalMiniAppMarkup(buttonText = '📖 MỞ MINI APP ÔN TẬP') {
    const baseUrl = this.getMiniAppBaseUrl();
    if (baseUrl && baseUrl.startsWith('https://')) {
      return {
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: buttonText,
                web_app: { url: baseUrl }
              }
            ]
          ]
        }
      };
    }
    return {};
  }

  createStudyMarkup(targetUrl, buttonText = '📖 MỞ MINI APP ÔN TẬP') {
    if (targetUrl && targetUrl.startsWith('https://')) {
      return {
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: buttonText,
                web_app: { url: targetUrl }
              }
            ]
          ]
        }
      };
    }
    return {};
  }

  // Đăng ký danh sách Menu Commands chính thức cho Telegram
  async registerBotCommands() {
    try {
      await this.sendRequest('setMyCommands', {
        commands: [
          { command: 'app', description: 'Mở Mini App ôn tập Flashcard & Tóm tắt' },
          { command: 'thongke', description: 'Xem tiến độ SRS, số bài & thẻ Flashcard' },
          { command: 'chiase', description: 'Tạo link chia sẻ chỉ-xem cho cả lớp' },
          { command: 'nhacon', description: 'Bật/tắt nhắc ôn bài tự động theo lịch SRS' },
          { command: 'xoa', description: 'Xóa toàn bộ dữ liệu & làm mới Mini App' },
          { command: 'help', description: 'Xem hướng dẫn sử dụng bot' }
        ]
      });

      if (this.frontendBaseUrl && this.frontendBaseUrl.startsWith('https://')) {
        await this.sendRequest('setChatMenuButton', {
          menu_button: {
            type: 'web_app',
            text: '📖 Mở Mini App',
            web_app: {
              url: this.frontendBaseUrl
            }
          }
        });
      }
      console.log('[Telegram Bot] Đã đăng ký Menu Commands & Chat Menu Button thành công.');
    } catch (e) {
      console.warn('[Telegram Bot] Lỗi đăng ký commands:', e.message);
    }
  }

  /**
   * Kiểm tra và gửi nhắc ôn SRS định kỳ cho các user có thẻ sắp quên / đến hạn.
   */
  async checkAndSendSrsReminders() {
    try {
      const dueUsers = await getUsersWithDueCards();
      for (const item of dueUsers) {
        const isHttpsMiniApp = this.frontendBaseUrl.startsWith('https://');
        const studyLink = this.getStudyLink(item.userId, item.userName || '');
        const msg =
          `⏰ <b>Đến giờ ôn bài rồi!</b>\n\n` +
          `Bạn đang có <b>${item.dueCount} thẻ Flashcard</b> đến hạn lặp lại ngắt quãng` +
          (item.weakCount > 0 ? ` (trong đó <b>${item.weakCount} thẻ</b> dễ quên cần củng cố)` : '') +
          `.\nÔn nhanh 2 phút ngay bây giờ để giữ trí nhớ dài hạn nhé!\n\n` +
          (isHttpsMiniApp
            ? `👇 <i>Chạm nút bên dưới để mở đúng kho thẻ cá nhân của bạn.</i>\n`
            : `🔗 ${escapeHtml(studyLink)}\n`) +
          `<i>Gõ /nhacon tat nếu bạn muốn tạm tắt nhắc nhở.</i>`;

        await this.sendMessage(
          item.userId,
          msg,
          this.createPersonalMiniAppMarkup('🔥 ÔN NGAY CÁC THẺ ĐẾN HẠN')
        );
        await markUserReminded(item.userId);
      }
    } catch (err) {
      console.warn('[Telegram SRS Reminder Error]', err.message);
    }
  }

  startReminderScheduler() {
    if (this.reminderTimer) return;
    // Kiểm tra mỗi 30 phút một lần
    const intervalMs = 30 * 60 * 1000;
    this.reminderTimer = setInterval(() => {
      if (this.isRunning) {
        this.checkAndSendSrsReminders();
      }
    }, intervalMs);
    // Kiểm tra lần đầu sau 1 phút khởi động
    this.initialReminderTimer = setTimeout(() => {
      this.initialReminderTimer = null;
      if (this.isRunning) {
        this.checkAndSendSrsReminders();
      }
    }, 60 * 1000);
  }

  isSupportedMimeType(mimeType = '', fileName = '') {
    const mime = String(mimeType || '').toLowerCase();
    const name = String(fileName || '').toLowerCase();
    if (mime === 'application/pdf' || name.endsWith('.pdf')) return true;
    if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(name)) return true;
    if (mime.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|oga|aac|flac)$/i.test(name)) return true;
    if (mime === 'text/plain' || name.endsWith('.txt')) return true;
    return false;
  }

  async handleUpdate(update) {
    const msg = update.message;
    if (!msg || !msg.chat) return;

    const chatId = msg.chat.id;
    const isPrivateChat = msg.chat.type === 'private';
    const isHttpsMiniApp = this.frontendBaseUrl.startsWith('https://');
    const userId = String(msg.from?.id || chatId);
    const displayName = this.getTelegramDisplayName(msg.from);
    const text = msg.text?.trim() || '';
    const lowerText = text.toLowerCase();
    // Chuẩn hóa lệnh kể cả khi Telegram gửi kèm hậu tố @botname (vd: /app@flashcardceaterbot)
    const [rawCmd = '', ...cmdArgs] = lowerText.split(/\s+/);
    const cmd = rawCmd.replace(/@[a-z0-9_]+$/i, '');
    const studyLink = this.getStudyLink(userId, displayName);
    // Chỉ hiển thị link trình duyệt có token trong chat riêng tư khi chưa có Mini App HTTPS (tránh rò rỉ khi forward/group)
    const shouldPrintRawStudyLink = isPrivateChat && !isHttpsMiniApp;

    if (displayName) {
      updateUserProfile(userId, displayName).catch(() => {});
    }

    console.log(`[Telegram Bot] Nhận tin từ user ${userId} (${msg.from?.first_name || ''}): ${text || (msg.document ? 'File: ' + msg.document.file_name : 'Media')}`);

    // 1. Lệnh /xoa hoặc /clear hoặc /reset
    if (cmd === '/xoa' || cmd === '/clear' || cmd === '/reset' || lowerText === 'xóa' || lowerText === 'xoa') {
      const deleted = await deleteUserData(userId);
      if (deleted) {
        await this.sendMessage(
          chatId,
          `🗑️ <b>Đã dọn dẹp sạch sẽ toàn bộ dữ liệu!</b>\n\nToàn bộ bài học, tóm tắt và thẻ Flashcard của bạn trong Mini App đã được xóa hoàn toàn. Khi bạn gửi file mới, Mini App sẽ bắt đầu lại từ đầu.`
        );
      } else {
        await this.sendMessage(chatId, `ℹ️ Bạn hiện chưa có dữ liệu nào trong Mini App để xóa.`);
      }
      return;
    }

    // 2. Lệnh /chiase — Tạo link chỉ-xem cho cả lớp/nhóm học
    if (cmd === '/chiase' || cmd === '/share') {
      const share = await createOrUpdateShare(userId, 'all');
      if (!share) {
        await this.sendMessage(
          chatId,
          `ℹ️ Bạn chưa có bài học nào để chia sẻ. Hãy gửi tài liệu trước rồi gõ <b>/chiase</b> nhé!`
        );
      } else {
        const shareUrl = this.getShareLink(share.shareCode);
        await this.sendMessage(
          chatId,
          `🔗 <b>Link Chia Sẻ Cho Lớp / Nhóm Học (Chế độ Chỉ Ôn Tập):</b>\n\n` +
          `📚 <b>${escapeHtml(share.title)}</b> (${share.flashcards.length} thẻ Flashcard)\n` +
          `👉 ${escapeHtml(shareUrl)}\n\n` +
          `<i>Bạn bè mở link này có thể ôn tập thoải mái mà không làm ảnh hưởng hay xóa dữ liệu gốc của bạn!</i>`,
          this.createStudyMarkup(shareUrl, '👥 MỞ BỘ THẺ CHIA SẺ')
        );
      }
      return;
    }

    // 3. Lệnh /nhacon — Bật/tắt nhắc ôn SRS
    if (cmd === '/nhacon') {
      const arg = cmdArgs[0];
      if (arg === 'tat' || arg === 'off' || arg === 'tắt') {
        await setUserReminderPreference(userId, false);
        await this.sendMessage(chatId, `🔕 Đã <b>tắt</b> nhắc ôn bài tự động. Bạn có thể bật lại bất kỳ lúc nào bằng lệnh <b>/nhacon bat</b>.`);
      } else if (arg === 'bat' || arg === 'on' || arg === 'bật') {
        await setUserReminderPreference(userId, true);
        await this.sendMessage(chatId, `🔔 Đã <b>bật</b> nhắc ôn bài tự động! Bot sẽ nhắc bạn khi có thẻ Flashcard đến hạn lặp lại ngắt quãng (SRS).`);
      } else {
        const user = await getUserData(userId);
        const enabled = user?.remindersEnabled !== false;
        await this.sendMessage(
          chatId,
          `⏰ <b>Trạng thái nhắc ôn tự động (SRS):</b> ${enabled ? '🔔 Đang BẬT' : '🔕 Đang TẮT'}\n\n` +
          `• Gõ <b>/nhacon bat</b> để bật nhắc khi có thẻ sắp quên\n` +
          `• Gõ <b>/nhacon tat</b> để tạm tắt nhắc nhở`
        );
      }
      return;
    }

    // 4. Lệnh /thongke hoặc /status
    if (cmd === '/thongke' || cmd === '/status' || cmd === '/info') {
      const user = await getUserData(userId);
      if (!user || !user.allFlashcards?.length) {
        await this.sendMessage(
          chatId,
          `📊 <b>Báo Cáo Tiến Độ:</b>\n\nBạn chưa nạp bài giảng nào. Hãy gửi file ghi âm, ảnh chụp bài hoặc PDF để bắt đầu học nhé!`
        );
      } else {
        const summaryCount = user.lessons?.reduce((sum, l) => sum + (l.summary?.length || 0), 0) || 0;
        const srs = user.srsProgress || {};
        let mastered = 0;
        let learning = 0;
        let due = 0;
        const now = Date.now();
        for (const c of user.allFlashcards) {
          const p = srs[String(c.id)];
          if (p?.level === 'mastered') mastered += 1;
          else if (p?.level === 'learning') learning += 1;
          const dueIso = p?.due_at || p?.nextReviewAt;
          if (dueIso && new Date(dueIso).getTime() <= now) due += 1;
        }
        const fresh = Math.max(0, user.allFlashcards.length - mastered - learning);
        const streakCurrent = user.streak?.current || 0;
        const streakBest = user.streak?.best || 0;

        await this.sendMessage(
          chatId,
          `📊 <b>Thống Kê Kho Học Liệu &amp; SRS:</b>\n\n` +
          (streakCurrent > 0 ? `• 🔥 Chuỗi ngày học: <b>${streakCurrent} ngày liên tiếp</b> (Kỷ lục: ${streakBest} ngày)\n` : '') +
          `• Số bài học đã nạp: <b>${user.lessons?.length || 0} bài</b>\n` +
          `• Tổng số Flashcard: <b>${user.allFlashcards.length} thẻ</b> (Tóm tắt: ${summaryCount} ý)\n` +
          `• Mức độ thuộc: 🟢 Đã thuộc <b>${mastered}</b> • 🟡 Đang nhớ <b>${learning}</b> • ⚪ Mới <b>${fresh}</b>\n` +
          (due > 0 ? `• ⏰ Đến hạn ôn lại: <b>${due} thẻ</b>\n` : '') +
          `• Cập nhật gần nhất: <i>${new Date(user.updated_at).toLocaleString('vi-VN')}</i>\n\n` +
          (shouldPrintRawStudyLink
            ? `🔗 <b>Link ôn tập riêng của bạn:</b>\n${escapeHtml(studyLink)}`
            : isHttpsMiniApp
            ? `👇 <i>Chạm nút bên dưới để mở đúng kho thẻ cá nhân của bạn trong Mini App.</i>`
            : `<i>Hãy nhắn tin riêng với bot để nhận link ôn tập cá nhân.</i>`),
          this.createPersonalMiniAppMarkup()
        );
      }
      return;
    }

    // 5. Lệnh /help hoặc /huongdan
    if (cmd === '/help' || cmd === '/huongdan') {
      await this.sendMessage(
        chatId,
        `💡 <b>HƯỚNG DẪN SỬ DỤNG TRỢ LÝ HỌC TẬP AI</b>\n\n` +
        `1️⃣ <b>Gửi tài liệu:</b> Gửi trực tiếp file ghi âm bài giảng (MP3/M4A), ảnh bài tập/bảng (JPG/PNG), hoặc tài liệu (PDF).\n` +
        `2️⃣ <b>Xử lý tự động:</b> Google Gemini AI sẽ trích xuất nội dung, làm tóm tắt cốt lõi và sinh bộ thẻ Flashcard.\n` +
        `3️⃣ <b>Học trên Mini App:</b> Hỗ trợ chọn từng bài riêng biệt, 2 chế độ <b>Chọn 4 đáp án</b> &amp; <b>Tự nhớ vuốt trái/phải</b>, tự lưu tiến độ SRS và chia sẻ cho lớp.\n\n` +
        `📌 <b>Các lệnh điều khiển:</b>\n` +
        `• <b>/app</b> : Mở Mini App ôn tập\n` +
        `• <b>/thongke</b> : Xem tiến độ thuộc bài (SRS) và số thẻ\n` +
        `• <b>/chiase</b> : Tạo link chia sẻ chỉ-xem cho cả lớp\n` +
        `• <b>/nhacon</b> : Bật/tắt nhắc ôn bài tự động\n` +
        `• <b>/xoa</b> : Xóa sạch toàn bộ dữ liệu bài học\n` +
        `• <b>/help</b> : Xem lại hướng dẫn này`
      );
      return;
    }

    // 6. Lệnh /start hoặc /app
    if (cmd === '/start' || cmd === '/app' || cmd === '/on') {
      const user = await getUserData(userId);

      if (user && user.allFlashcards?.length > 0) {
        await this.sendMessage(
          chatId,
          `👋 <b>Chào mừng ${displayName ? escapeHtml(displayName) : 'bạn'} trở lại!</b>\n\nBạn đang có <b>${user.lessons?.length || 0} bài học</b> với <b>${user.allFlashcards.length} thẻ Flashcard</b> sẵn sàng ôn tập.\n\n` +
          (shouldPrintRawStudyLink
            ? `🔗 <b>Link ôn tập riêng của bạn:</b>\n${escapeHtml(studyLink)}`
            : isHttpsMiniApp
            ? `👇 <i>Chạm nút bên dưới để mở đúng kho thẻ cá nhân của bạn trong Mini App.</i>`
            : `<i>Hãy nhắn tin riêng với bot để nhận link ôn tập cá nhân.</i>`),
          this.createPersonalMiniAppMarkup()
        );
      } else {
        await this.sendMessage(
          chatId,
          `👋 <b>Chào mừng ${displayName ? escapeHtml(displayName) : 'bạn'} đến với Trợ Lý Ôn Tập AI!</b>\n\n👉 Hãy gửi cho bot:\n• File ghi âm bài giảng (MP3, M4A, WAV)\n• Ảnh chụp bảng / bài tập (JPG, PNG)\n• Tài liệu hoặc slide (PDF)\n\nGemini AI sẽ tự động phân tích và tạo bộ Flashcard + Tóm tắt trên Mini App cho bạn!\n\n<i>Gõ /help để xem danh sách lệnh, hoặc /chiase để chia sẻ bộ thẻ cho cả lớp.</i>`
        );
      }
      return;
    }

    // 7. Xử lý file đính kèm (Ảnh, Âm thanh, Tài liệu PDF)
    const photo = Array.isArray(msg.photo) ? msg.photo.at(-1) : null;
    const file = msg.voice ?? msg.audio ?? msg.document ?? photo;

    if (!file) {
      await this.sendMessage(
        chatId,
        `Vui lòng gửi file bài giảng (PDF), ảnh bảng/bài tập (JPG/PNG) hoặc ghi âm (MP3/M4A/WAV). Hoặc gõ <b>/app</b> để mở Mini App, <b>/help</b> để xem hướng dẫn.`
      );
      return;
    }

    if (file.file_size && file.file_size > 20 * 1024 * 1024) {
      await this.sendMessage(
        chatId,
        `⚠️ <b>File vượt quá giới hạn cho phép:</b> Dung lượng file là ${(file.file_size / (1024 * 1024)).toFixed(1)}MB. Vui lòng gửi file có dung lượng <b>dưới 20MB</b>.`
      );
      return;
    }

    let mime = 'application/pdf';
    if (msg.voice) mime = msg.voice.mime_type || 'audio/ogg';
    else if (msg.audio) mime = msg.audio.mime_type || 'audio/mp3';
    else if (photo) mime = 'image/jpeg';
    else if (msg.document) {
      mime = msg.document.mime_type || 'application/octet-stream';
      if (!this.isSupportedMimeType(mime, msg.document.file_name)) {
        await this.sendMessage(
          chatId,
          `⚠️ <b>Định dạng file chưa được hỗ trợ:</b> <code>${escapeHtml(msg.document.file_name || mime)}</code>\n\nVui lòng chuyển sang <b>PDF</b>, <b>ảnh (JPG/PNG)</b>, <b>file văn bản (TXT)</b> hoặc <b>ghi âm (MP3/M4A/WAV)</b> rồi gửi lại nhé!`
        );
        return;
      }
      if (mime === 'application/octet-stream' && String(msg.document.file_name || '').toLowerCase().endsWith('.pdf')) {
        mime = 'application/pdf';
      }
    }

    const isQueued = this.activeAnalyses >= this.maxConcurrentAnalyses;
    const progressRes = await this.sendMessage(
      chatId,
      isQueued
        ? `⏳ <b>Hệ thống đang phân tích tài liệu khác...</b>\nFile của bạn đã được xếp hàng và sẽ tự động xử lý ngay sau ít giây.`
        : `⏳ <b>Đang tải file và gọi Google Gemini phân tích bài học...</b>`
    );
    const progressMessageId = progressRes?.result?.message_id || null;
    let lastProgressText = '';
    let lastEditAt = 0;

    const updateProgressText = async (nextText, force = false) => {
      if (!progressMessageId || nextText === lastProgressText) return;
      const now = Date.now();
      if (!force && now - lastEditAt < 2500) return;
      lastProgressText = nextText;
      lastEditAt = now;
      await this.editMessageText(chatId, progressMessageId, nextText);
    };

    try {
      const studyMaterial = await this.enqueueAnalysis(async () => {
        if (isQueued) {
          await updateProgressText(
            `⏳ <b>Đang tải file và gọi Google Gemini phân tích bài học...</b>`,
            true
          );
        }
        const buffer = await this.getFile(file.file_id);
        return await analyzeWithGemini(buffer, mime, this.geminiApiKey, {
          onStatusUpdate: async (info) => {
            if (info.phase === 'fallback_model') {
              await updateProgressText(
                `⏳ <b>Máy chủ AI chính đang bận...</b>\nBot đang tự động chuyển sang model dự phòng để xử lý nhanh hơn cho bạn.`
              );
            } else if (info.phase === 'retry_round') {
              await updateProgressText(
                `⏳ <b>Google Gemini đang có lượng truy cập cao...</b>\nBot đang tự động thử lại (vòng ${info.round}/${info.maxRounds}) sau khoảng ${info.delaySec} giây, bạn đợi thêm chút nhé!`
              );
            }
          }
        });
      });

      const lessonEntry = {
        lesson_id: 'l_' + Date.now(),
        title: studyMaterial.title || 'Bài học mới',
        created_at: new Date().toISOString(),
        needs_review: Boolean(studyMaterial.needs_review),
        warnings: Array.isArray(studyMaterial.warnings) ? studyMaterial.warnings : [],
        flashcards: studyMaterial.flashcards || [],
        mcqs: studyMaterial.mcqs || [],
        summary: studyMaterial.summary || []
      };

      await appendStudyMaterial(userId, lessonEntry, displayName);

      await updateProgressText(`✅ <b>Đã hoàn tất phân tích bài giảng!</b>`, true);

      await this.sendMessage(
        chatId,
        `✅ <b>Đã phân tích xong bài học!</b>\n\n` +
        `📚 <b>Chủ đề:</b> ${escapeHtml(lessonEntry.title)}\n` +
        `✨ Đã tạo: <b>${lessonEntry.flashcards.length} thẻ Flashcard</b> &amp; <b>${lessonEntry.summary.length} ý Tóm tắt</b>.\n\n` +
        (shouldPrintRawStudyLink
          ? `🔗 <b>Link ôn tập riêng của bạn:</b>\n${escapeHtml(studyLink)}\n<i>(Mở link trên trình duyệt để ôn tập; dùng /chiase nếu muốn chia sẻ cho lớp)</i>`
          : isHttpsMiniApp
          ? `👇 <i>Chạm vào nút bên dưới để mở Mini App ôn tập (chỉ hiển thị dữ liệu của riêng bạn):</i>`
          : `<i>Hãy nhắn tin riêng với bot và gõ /app để mở kho thẻ cá nhân.</i>`),
        this.createPersonalMiniAppMarkup()
      );
    } catch (err) {
      console.error('[Telegram Analyze Error]', err?.technicalMessage || err?.message || err);
      const friendlyError = err?.userMessage || 'Không thể phân tích bài giảng lúc này do sự cố tạm thời. Bạn vui lòng thử lại sau ít phút nhé!';
      await updateProgressText(`⚠️ <b>Chưa thể hoàn tất phân tích lúc này.</b>`, true);
      await this.sendMessage(
        chatId,
        `❌ <b>Chưa thể phân tích bài giảng lúc này</b>\n\n${escapeHtml(friendlyError)}`
      );
    }
  }

  async startPolling() {
    this.isRunning = true;
    console.log('[Telegram Bot] Bắt đầu lắng nghe tin nhắn...');
    await this.registerBotCommands();
    this.startReminderScheduler();

    while (this.isRunning) {
      try {
        const updates = await this.sendRequest('getUpdates', {
          offset: this.offset,
          timeout: 25
        });

        if (updates.ok && Array.isArray(updates.result)) {
          for (const u of updates.result) {
            this.offset = u.update_id + 1;
            this.handleUpdate(u).catch((err) => {
              console.error('[Telegram Handle Error]', err.message);
            });
          }
        } else if (!updates.ok) {
          console.warn(
            '[Telegram Polling Warning]',
            updates.error_code || '',
            updates.description || 'Unknown getUpdates error'
          );
          await new Promise((r) => setTimeout(r, 5000));
        }
      } catch (e) {
        console.error('[Telegram Bot Error]', e.message);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }

  stop() {
    this.isRunning = false;
    if (this.reminderTimer) {
      clearInterval(this.reminderTimer);
      this.reminderTimer = null;
    }
    if (this.initialReminderTimer) {
      clearTimeout(this.initialReminderTimer);
      this.initialReminderTimer = null;
    }
  }
}
