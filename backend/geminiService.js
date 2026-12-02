import { isPlaceholderSecret } from './telegramAuth.js';

function safeParseJsonResponse(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    // Dự phòng: trích xuất khối JSON ngoài cùng nếu model chèn thêm lời dẫn
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Phản hồi từ Gemini không đúng định dạng JSON hợp lệ.');
  }
}

function normalizeStudyMaterial(parsed) {
  const now = Date.now();
  const rawSummary = Array.isArray(parsed?.summary) ? parsed.summary : [];
  const rawFlashcards = Array.isArray(parsed?.flashcards) ? parsed.flashcards : [];

  const summary = rawSummary
    .filter((item) => item && typeof item.text === 'string' && item.text.trim())
    .map((item) => ({
      text: item.text.trim(),
      quote: typeof item.quote === 'string' ? item.quote.trim() : ''
    }));

  const flashcards = rawFlashcards
    .filter((c) => c && typeof c.front === 'string' && typeof c.back === 'string' && c.front.trim() && c.back.trim())
    .slice(0, 19)
    .map((c, idx) => ({
      id: typeof c.id === 'string' && c.id.trim() ? c.id.trim() : `fc_${now}_${idx + 1}`,
      front: c.front.trim(),
      back: c.back.trim(),
      wrong_options: Array.isArray(c.wrong_options)
        ? c.wrong_options.filter((w) => typeof w === 'string' && w.trim()).map((w) => w.trim()).slice(0, 3)
        : [],
      quote: typeof c.quote === 'string' ? c.quote.trim() : ''
    }));

  return {
    title: typeof parsed?.title === 'string' && parsed.title.trim()
      ? parsed.title.trim().slice(0, 160)
      : 'Bài học mới',
    summary,
    flashcards,
    mcqs: [],
    needs_review: Boolean(parsed?.needs_review),
    warnings: Array.isArray(parsed?.warnings) ? parsed.warnings : []
  };
}

export async function analyzeWithGemini(fileBuffer, mimeType, apiKey) {
  if (isPlaceholderSecret(apiKey)) {
    return {
      title: 'Tài liệu học tập (Chế độ giả lập Demo)',
      summary: [
        {
          text: 'Gemini API Key chưa được cấu hình trong backend/.env. Đây là dữ liệu mẫu demo tự động.',
          quote: 'Vui lòng bổ sung GEMINI_API_KEY vào backend/.env'
        }
      ],
      flashcards: [
        {
          id: 'fc_' + Date.now() + '_1',
          front: 'Làm thế nào để kích hoạt Gemini AI thật?',
          back: 'Điền GEMINI_API_KEY vào file backend/.env để kích hoạt phân tích AI.',
          wrong_options: ['Không cần cấu hình gì', 'Chỉ cần token bot', 'Cần cài lại ứng dụng'],
          quote: 'GEMINI_API_KEY=YOUR_GEMINI_API_KEY_HERE'
        },
        {
          id: 'fc_' + Date.now() + '_2',
          front: 'Làm sao để xóa toàn bộ tài liệu cũ trong Mini App?',
          back: 'Gõ lệnh /xoa trong bot Telegram hoặc bấm nút xóa trên góc phải Mini App.',
          wrong_options: ['Khởi động lại điện thoại', 'Gỡ cài đặt Telegram', 'Đổi tên file PDF'],
          quote: 'Lệnh /xoa sẽ dọn dẹp sạch cơ sở dữ liệu'
        }
      ],
      mcqs: [],
      needs_review: true,
      warnings: ['Demo Mode: Chưa cấu hình GEMINI_API_KEY thật']
    };
  }

  const base64Data = fileBuffer.toString('base64');

  const systemPrompt = `Bạn là trợ lý học tập chuyên nghiệp. Hãy đọc và phân tích kỹ tài liệu đính kèm (âm thanh, hình ảnh hoặc tài liệu PDF/văn bản).
Tạo học liệu ôn thi bằng tiếng Việt theo đúng cấu trúc JSON sau (KHÔNG dùng markdown fence như \`\`\`json, chỉ trả về JSON thuần):
{
  "title": "Tên chủ đề hoặc bài học (ngắn gọn, <= 160 ký tự)",
  "summary": [
    {
      "text": "Nội dung tóm tắt ý chính ngắn gọn, dễ hiểu",
      "quote": "Trích đoạn nguyên văn hỗ trợ từ tài liệu gốc"
    }
  ],
  "flashcards": [
    {
      "id": "chuỗi ngẫu nhiên",
      "front": "Câu hỏi hoặc khái niệm mặt trước",
      "back": "Đáp án đúng mặt sau",
      "wrong_options": ["Đáp án sai hợp lý 1", "Đáp án sai hợp lý 2", "Đáp án sai hợp lý 3"],
      "quote": "Trích đoạn nguyên văn từ tài liệu gốc"
    }
  ],
  "needs_review": true,
  "warnings": ["Các lưu ý nếu có phần mờ hoặc chưa rõ"]
}
Quy định nghiêm ngặt:
- Số lượng Flashcards: Dao động từ 5 đến tối đa 18 thẻ tùy độ dài tài liệu (bắt buộc DƯỚI 20 thẻ).
- Mỗi thẻ bắt buộc có front, back (đáp án đúng), wrong_options (đúng 3 phương án gây nhiễu sai hợp lý, không trùng với back) và quote.
- Summary: 3 đến 8 ý cốt lõi quan trọng nhất.
- Quote phải là trích đoạn có thật từ tài liệu gốc.`;

  const payload = {
    contents: [
      {
        parts: [
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Data
            }
          },
          {
            text: systemPrompt
          }
        ]
      }
    ],
    generationConfig: {
      response_mime_type: 'application/json',
      temperature: 0.2
    }
  };

  const models = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
  const maxAttemptsPerModel = 2;
  const retryableStatuses = new Set([429, 500, 502, 503, 504]);
  const requestTimeoutMs = 90000;
  let result;
  let lastError;

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    for (let attempt = 1; attempt <= maxAttemptsPerModel; attempt += 1) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(requestTimeoutMs)
        });

        if (res.ok) {
          result = await res.json();
          break;
        }

        const errText = await res.text();
        lastError = new Error(`Lỗi Gemini API (${res.status}, ${model}): ${errText.slice(0, 240)}`);

        // Nếu bị 429 quá tải ở model này, thử retry 1 lần rồi chuyển model fallback
        if (!retryableStatuses.has(res.status)) {
          break;
        }
      } catch (err) {
        lastError = new Error(`Lỗi kết nối Gemini (${model}): ${err.message}`);
      }

      if (attempt === maxAttemptsPerModel) break;

      const delayMs = 2000 * (2 ** (attempt - 1));
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    if (result) break;
  }

  if (!result) throw lastError ?? new Error('Gemini không trả về nội dung kết quả');

  const rawText = result.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error('Gemini không trả về nội dung kết quả');

  const parsed = safeParseJsonResponse(rawText);
  return normalizeStudyMaterial(parsed);
}
