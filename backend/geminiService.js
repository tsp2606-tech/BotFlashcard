export async function analyzeWithGemini(fileBuffer, mimeType, apiKey) {
  if (!apiKey || apiKey === 'REPLACE_WITH_YOUR_GEMINI_API_KEY') {
    return {
      title: 'Tài liệu học tập (Chế độ giả lập Demo)',
      summary: [
        {
          text: 'Gemini API Key chưa được cấu hình trong .env. Đây là bản demo tự động.',
          quote: 'Vui lòng bổ sung GEMINI_API_KEY vào backend/.env'
        }
      ],
      flashcards: [
        {
          id: 'fc_' + Date.now() + '_1',
          front: 'Làm thế nào để kích hoạt Gemini thật?',
          back: 'Điền GEMINI_API_KEY vào file backend/.env để kích hoạt AI',
          wrong_options: ['Không cần cấu hình gì', 'Chỉ cần token bot', 'Cần cài lại app'],
          quote: 'GEMINI_API_KEY=YOUR_KEY'
        },
        {
          id: 'fc_' + Date.now() + '_2',
          front: 'Làm sao để xóa tài liệu và link?',
          back: 'Gõ lệnh /xoa trong bot Telegram để xóa hết dữ liệu và hủy link.',
          quote: 'Lệnh /xoa sẽ dọn dẹp sạch cơ sở dữ liệu'
        }
      ],
      mcqs: [
        {
          id: 'mcq_' + Date.now() + '_1',
          question: 'Để kích hoạt bot Telegram với Google Gemini, bạn cần cấu hình gì?',
          options: [
            'Chỉ cần token Telegram',
            'Chỉ cần GEMINI_API_KEY',
            'Cả Telegram Bot Token và GEMINI_API_KEY',
            'Không cần gì cả'
          ],
          answer_index: 2,
          explanation: 'Bot cần Telegram Bot Token để tương tác và GEMINI_API_KEY để gọi mô hình AI phân tích tài liệu.',
          quote: 'Hệ thống kết hợp Telegram bot và Google Gemini API'
        }
      ],
      needs_review: true,
      warnings: ['Demo Mode: Chưa cấu hình GEMINI_API_KEY thật']
    };
  }

  const base64Data = fileBuffer.toString('base64');

  const systemPrompt = `Bạn là trợ lý học tập chuyên nghiệp. Hãy đọc và phân tích kỹ tài liệu đính kèm (âm thanh, hình ảnh hoặc tài liệu PDF/văn bản).
Tạo học liệu ôn thi bằng tiếng Việt chuẩn cấu trúc JSON sau (KHÔNG dùng markdown fence như \`\`\`json, chỉ trả về JSON thuần):
{
  "title": "Tên chủ đề hoặc bài học (ngắn gọn, <= 160 ký tự)",
  "summary": [
    {
      "text": "Nội dung tóm tắt ý chính",
      "quote": "Trích đoạn nguyên văn hỗ trợ từ tài liệu gốc"
    }
  ],
  "flashcards": [
    {
      "id": "chuỗi ngẫu nhiên",
      "front": "Câu hỏi hoặc khái niệm mặt trước",
      "back": "Đáp án đúng mặt sau",
      "wrong_options": ["Đáp án sai 1", "Đáp án sai 2", "Đáp án sai 3"],
      "quote": "Trích đoạn nguyên văn"
    }
  ],
  "mcqs": [
    {
      "id": "chuỗi ngẫu nhiên",
      "question": "Câu hỏi trắc nghiệm",
      "options": ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"],
      "answer_index": 0,
      "explanation": "Giải thích chi tiết tại sao đáp án đúng",
      "quote": "Trích đoạn nguyên văn"
    }
  ],
  "needs_review": true,
  "warnings": ["Các lưu ý nếu có phần mờ hoặc chưa rõ"]
}
Quy định nghiêm ngặt:
- Số lượng Flashcards: Bắt buộc DƯỚI 20 thẻ (dao động từ 5 đến tối đa 18 flashcards tùy độ dài tài liệu). Mỗi thẻ phải có front, back (đáp án đúng), wrong_options (đúng 3 phương án gây nhiễu sai hợp lý) và quote.
- Số lượng Trắc nghiệm (MCQ): Bắt buộc DƯỚI 20 câu (dao động từ 3 đến 10 câu, mỗi câu đúng 4 lựa chọn, answer_index từ 0 đến 3).
- Quote phải là trích đoạn có thật nguyên văn từ tài liệu gốc.`;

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
  const retryableStatuses = new Set([500, 502, 503, 504]);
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
          signal: AbortSignal.timeout(35000)
        });

        if (res.ok) {
          result = await res.json();
          break;
        }

        const errText = await res.text();
        lastError = new Error(`Lỗi Gemini API (${res.status}, ${model}): ${errText}`);
        if (!retryableStatuses.has(res.status)) {
          // Model này không hỗ trợ hoặc lỗi client, chuyển sang model tiếp theo
          break;
        }
      } catch (err) {
        lastError = new Error(`Lỗi kết nối Gemini (${model}): ${err.message}`);
      }

      if (attempt === maxAttemptsPerModel) break;

      const delayMs = 1500 * (2 ** (attempt - 1));
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    if (result) break;
  }

  if (!result) throw lastError ?? new Error('Gemini không trả về nội dung kết quả');

  const rawText = result.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error('Gemini không trả về nội dung kết quả');

  return JSON.parse(rawText.trim());
}
