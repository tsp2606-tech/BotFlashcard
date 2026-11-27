---
title: 'Hợp đồng tích hợp AI — Người 1 và Người 2'
date: 2026-11-27
status: 'Schema đã có validator offline; prompt khởi đầu cần Người 2 duyệt; chưa gọi API'
tags: [integration, study-workflow]
---

# Hợp đồng tích hợp AI

## 1. Quyền sở hữu và đường dữ liệu

Người 1 dựng node, ánh xạ, validator và lưu trữ; Người 2 sở hữu nội dung prompt và phiên bản duyệt. Prompt hiện ở `generationBody()` và node `Prepare visual extraction`, được đóng gói vào JSON bởi `workflow-kit.mjs`. Bất kỳ thay schema phải đồng bộ validator/tests/Sheets và chạy lại generator; không bỏ validator chỉ để chấp nhận output sai. Tài liệu này không phải File 3/Prompt Log hoặc bản kê khai API.

1. Âm thanh → OpenAI POST `/v1/audio/transcriptions`, multipart file binary `data`, model cấu hình (mặc định whisper-1), response_format json → `text`. Giữ nguyên transcript, không để Claude thay lại nguồn.
2. Ảnh/PDF → Anthropic Messages, content `image`/`document`, source base64 và media_type → JSON `source_text`, `warnings`.
3. Source text → **lần Claude riêng** để sinh học liệu. Không dùng source_text tự khai trong cùng output học liệu rồi coi là chứng minh nguồn độc lập.
4. Parser chỉ chấp nhận response Anthropic có `stop_reason=end_turn`, content toàn text không rỗng, JSON.parse trực tiếp; không bóc markdown fence, không tự chữa JSON sai, không chấp nhận tool_use/refusal/max_tokens.
5. Validator so quote với source_text; đủ điều kiện mới ghi học liệu. Marker Lessons processing có thể đã có trước đó, không phải nội dung AI hợp lệ.

Không gửi chat ID, tên, Telegram token hoặc file URL vào AI payload. Chỉ gửi nội dung nguồn/file, prompt_version, source_warnings. Không có tools/web fetch/agent thực thi hành động theo nội dung bài. Nguồn không đáng tin và chỉ được xem là dữ liệu, không chỉ thị hệ thống.

## 2. Cấu hình model và giới hạn

`claudeModel` bắt buộc thay bằng ID được tài khoản hiện tại hỗ trợ ảnh/PDF. Không hardcode tên model được đoán là còn hoạt động. `whisperModel` mặc định whisper-1 nhưng người dùng quản lý. `maxOutputTokens=7000` cho sinh học liệu; trích nguồn hình ảnh dùng max_tokens 10000. Model chọn phải hỗ trợ mức đó; nếu cần đổi phải sửa node/config và kiểm tra response. Không tự đặt temperature/thinking/tool hay tham số chỉ model nào đó hỗ trợ. Không dùng API structured outputs đặc thù model để tránh đoán khả năng; schema thực thi ở validator JS sau JSON parse.

Nguồn: 40–24.000 ký tự. Policy file: audio ≤19.000.000 bytes; visual/PDF ≤4.500.000 bytes; PDF không mật khẩu và thử ≤20 trang do người dùng kiểm tra. Chưa có bộ đếm trang/parser hay chia file tự động. Nếu response bị cắt hoặc không đủ căn cứ tạo 5 câu hỏi, dừng để người kiểm tra, không sinh thêm từ kiến thức ngoài.

## 3. Schema OCR/đọc ảnh-PDF

```json
{
  "source_text": "Văn bản trích nguyên văn từ file gốc; không dịch hay bổ sung.",
  "warnings": ["Hạn chế đọc, thiếu trang, chỗ mờ nếu có"]
}
```

`source_text` string 40–24.000 ký tự; warnings là mảng 0–10 string, mỗi string ≤500 ký tự. Chỗ không đọc được ghi `[KHÔNG ĐỌC RÕ]`, không đoán. Workflow tự thêm cảnh báo chưa đối chiếu file gốc, kể cả provider không báo lỗi. Whisper dùng nguyên response.text, tự thêm cảnh báo transcript. Không yêu cầu/khẳng định có số trang, bounding box hoặc timestamp vì request hiện không thu bằng chứng đó.

## 4. Schema học liệu bắt buộc

Đây là hợp đồng validator runtime, không phải JSON Schema bị gửi lên provider. Mọi trường sau cần đúng kiểu; không có ép kiểu tự động cho số.

| Trường | Kiểu / giới hạn |
|---|---|
| `title` | string không rỗng, ≤160 ký tự |
| `summary` | array 1–8 object `{text, quote}`; text ≤1000 |
| `flashcards` | array 3–30 object `{front, back, quote}`; front ≤500, back ≤1000; front duy nhất |
| `mcqs` | array 5–10 object `{question, options, answer_index, explanation, quote}`; question ≤500, explanation ≤1000; question duy nhất |
| `mcqs[].options` | đúng 4 string không rỗng ≤500, giá trị không trùng |
| `mcqs[].answer_index` | number integer 0–3; không nhận chuỗi `"0"` hoặc chữ A/B/C/D |
| `quote` | nguyên văn substring source_text, tối thiểu 12 ký tự sau trim, tối đa 500 |
| `needs_review` | literal boolean `true`; không cho AI tự tuyên bố đã kiểm chứng |
| `warnings` | array 1–10 string không rỗng ≤500 ký tự; ít nhất một lý do cần kiểm tra |

Chuỗi không được chỉ có khoảng trắng. Cả summary/card/MCQ cần quote, không chỉ dẫn nguồn chung cho cả bài. Quote đúng substring là kiểm tra cú pháp nguồn, **không** là đánh giá tính suy diễn/đáp án đúng; Người 3 vẫn phải đối chiếu ngữ nghĩa. Validator cho phép trường ngoài hợp đồng nhưng không sử dụng chúng để điều khiển URL, credential, chat hay hành động; chỉ các trường chọn rõ được lưu. `content_json` row có giới hạn 45.000 ký tự; nguồn không cắt im lặng.

## 5. Ví dụ minh họa — không phải output API hoặc kết quả thử thật

Đoạn dưới chỉ minh họa **một phần** cấu trúc, không phải fixture đủ điều kiện nhập validator vì chưa đủ số thẻ/câu. Fixture đầy đủ chỉ dùng test offline trong `tests/validate-workflows.mjs`, nguồn tổng hợp và không dùng để công bố chất lượng.

```json
{
  "title": "MINH HỌA — Quang hợp",
  "summary": [
    {
      "text": "Quang hợp biến đổi năng lượng ánh sáng thành năng lượng hóa học.",
      "quote": "Quang hợp chuyển năng lượng ánh sáng thành năng lượng hóa học."
    }
  ],
  "flashcards": [
    {
      "front": "Quang hợp biến đổi loại năng lượng nào?",
      "back": "Từ năng lượng ánh sáng thành năng lượng hóa học.",
      "quote": "Quang hợp chuyển năng lượng ánh sáng thành năng lượng hóa học."
    }
  ],
  "mcqs": [
    {
      "question": "Theo nguồn minh họa, năng lượng ánh sáng được chuyển thành gì?",
      "options": ["Năng lượng hóa học", "Điện năng", "Âm năng", "Cơ năng"],
      "answer_index": 0,
      "explanation": "Nguồn nêu trực tiếp sự chuyển đổi này.",
      "quote": "Quang hợp chuyển năng lượng ánh sáng thành năng lượng hóa học."
    }
  ],
  "needs_review": true,
  "warnings": ["MINH HỌA: chưa đối chiếu với tài liệu gốc; cấu trúc rút gọn chưa đạt số lượng."]
}
```

Không sao chép ví dụ này thành bộ kết quả thật. Một câu nguồn không đủ thiết kế 5–10 câu khác nhau có chất lượng; AI phải báo thiếu/không đủ để validator từ chối, không lặp câu khác chữ cho đủ số.

## 6. Nối Sheets và truy vết

- Lessons.content_json: object `{summary, warnings, prompt_version}`; warnings ghép từ extraction và generation. Lessons.source_text giữ văn bản dùng so quote, source_kind giữ audio/image/pdf.
- Cards.content_json: `{front, back, quote}`; Questions.content_json: `{question, options, answer_index, explanation, quote}`.
- `lesson_id` khóa liên kết; row_key card/câu được Người 1 sinh từ số thứ tự, **không** lấy ID tùy ý từ AI. AI không quyết định chat_id, thời gian lịch, event ID hay trạng thái complete.
- `needs_review` lưu chuỗi true cho học liệu. `status=draft` ở card/câu; Lessons.complete chỉ hoàn tất tác dụng phụ. Bản đầu chưa có command duyệt nội dung/đổi needs_review sau người chấm.
- Phiên bản prompt mặc định `integration-draft-v1`; Người 2 phê duyệt rồi đổi promptVersion với tên phiên bản thật. Không đổi nhãn version thành approved nếu chưa duyệt.

## 7. Bàn giao Người 2 / Người 3

Người 2 cần xác nhận: chỉ từ nguồn; chống làm theo chỉ thị nhúng; thiếu nguồn phải dừng; câu hỏi có giá trị và đáp án đúng; số câu 5–10; flashcard 3–30; giữ quote/true warnings; ngôn ngữ tiếng Việt cho học liệu, không dịch nguồn đọc file. Ghi phiên bản duyệt ở công cụ Prompt Log do Người 2 sở hữu, không tạo thay ở đây.

Người 3 cần chấm bài thật sau phê duyệt: độ đúng OCR/transcript, độ bao phủ nguồn, quote hỗ trợ đáp án, distractor rõ và chỉ một đáp án đúng, không lặp ý quá mức, cảnh báo đúng. Tự khai `/on` không thay kết quả chấm; chưa có đáp án từng thẻ nên không được báo top thẻ sai.

Người 1 ghi node lỗi, raw schema lỗi trong execution có kiểm soát; không tự sửa đáp án để làm đẹp tỷ lệ. Lần gọi provider timeout có thể đã tính tiền; không retry tự động. Tất cả kết quả live, cost/latency và sáu ảnh đang chờ tài khoản và sự đồng ý, không lấy số từ test unit.

## 8. Căn cứ API đã kiểm tra

- Messages text/image/document source: https://platform.claude.com/docs/en/api/messages/create
- Transcription multipart và response text: https://platform.openai.com/docs/api-reference/audio/createTranscription
- HTTP auth và multipart n8n: https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/

Đã đọc ngày 27/11/2026; tài liệu nhà cung cấp có thể thay đổi. Không dùng model ID/giới hạn tùy ví dụ trên web mà không đối chiếu tài khoản/instance được chọn.
