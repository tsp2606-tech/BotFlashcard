export async function analyzeWithGemini(fileBuffer, mimeType, apiKey) {
  if (!apiKey || apiKey === 'REPLACE_WITH_YOUR_GEMINI_API_KEY') {
    return {
      title: 'Tài liệu học tập (Chế độ giả lập Demo)',
      summary: [
        {
          text: 'Gemini API Key chưa được cấu hình trong .env. Đây là bản demo tự động.',
          quote: 'Vui lòng bổ sung GEMINI_API_KEY vào D:\\LearnFullStack\\StudyBackend\\.env'
        }
      ],
      flashcards: [
        {
          id: 'fc_' + Date.now() + '_1',
          front: 'Làm thế nào để kích hoạt Gemini thật?',
          back: 'Điền GEMINI_API_KEY vào file .env trong D:\\LearnFullStack\\StudyBackend',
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

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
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
      "back": "Đáp án hoặc giải thích mặt sau",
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
Quy định: Tạo 3 đến 8 flashcards, 2 đến 5 câu hỏi trắc nghiệm (mỗi câu đúng 4 lựa chọn, answer_index từ 0 đến 3). Quote phải là trích đoạn có thật từ nội dung.`;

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

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Lỗi Gemini API (${res.status}): ${errText}`);
  }

  const result = await res.json();
  const rawText = result.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error('Gemini không trả về nội dung kết quả');

  return JSON.parse(rawText.trim());
}
