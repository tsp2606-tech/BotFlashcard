---
title: 'File 5 — Workflow trợ lý ôn tập cho Người 1'
type: 'feature'
created: '2026-11-27'
status: 'draft'
baseline_commit: 'NO_VCS'
context: ['D:/LearnFullStack/FE_TaskManagement/package.json']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Vấn đề:** Người 1 cần dựng luồng tự động tiếp nhận bài giảng, gọi các bước AI, lưu tài liệu và tạo lịch ôn; bàn giao JSON cùng File 5 và sáu ảnh cấu hình thật. Hiện chưa có workflow hay mã nguồn ứng dụng trong thư mục dự án.

**Phương án đề xuất chờ duyệt:** Dùng n8n Cloud, Telegram Bot, Google Sheets và Google Calendar. Kết nối OpenAI Whisper cho ghi âm và Claude API cho đọc ảnh/PDF, tổng hợp nội dung. Người 2 sở hữu và duyệt prompt; Người 1 chỉ cung cấp cấu hình nối các bước và prompt tích hợp ban đầu, không thay thế Prompt Log hay bản kê khai API.

## Boundaries & Constraints

**Luôn:** Tài liệu tiếng Việt; múi giờ Asia/Ho_Chi_Minh; ưu tiên node n8n tích hợp sẵn; workflow bàn giao ở trạng thái tắt; không kèm credential, dữ liệu cá nhân hay kết quả thử nghiệm giả. Nội dung AI phải có trích đoạn nguồn và nhãn cần kiểm tra khi không đủ căn cứ. Chỉ xử lý tin nhắn riêng từ chat ID được cho phép.

**Cần hỏi trước:** Duyệt stack và kế hoạch trước khi tạo workflow. Người dùng tự tạo tài khoản, nhập credential trong n8n và chấp nhận chi phí API. Chỉ kích hoạt bot, gửi tài liệu thật lên nhà cung cấp, ghi vào Google hoặc tạo sự kiện thật sau khi người dùng xác nhận. Không yêu cầu gửi khóa trong chat.

**Không làm:** File 1/3/4/6, hồ sơ dự thi, video hoặc nộp bài; không giả sáu ảnh cấu hình. Không thêm Drive, Notion và Anki trong bản đầu. Slide đầu vào là PDF; PowerPoint phải xuất PDF trước. Không khẳng định hệ thống đã chạy end-to-end nếu chưa có tài khoản và dữ liệu thật.

## I/O & Edge-Case Matrix

| Tình huống | Đầu vào / trạng thái | Kết quả mong muốn | Xử lý lỗi |
|---|---|---|---|
| Ghi âm | Voice/audio/file âm thanh hỗ trợ | Whisper → văn bản → Claude → lưu | Từ chối file vượt ngưỡng; báo bước lỗi, không báo thành công |
| Ảnh / slide | Ảnh hoặc PDF theo giới hạn API | Đọc nội dung → ghi chú, thẻ, 5–10 câu hỏi | Văn bản mờ/thiếu phải đánh dấu cần kiểm tra |
| Loại khác | File không hỗ trợ, tin nhắn thiếu file | Gửi hướng dẫn định dạng | Không gọi API trả phí |
| Không được phép | Chat ID ngoài danh sách / nhóm | Không xử lý, không gọi AI | Không lộ nội dung bài học |
| AI trả dữ liệu sai | JSON lỗi, thiếu nguồn, số câu ngoài 5–10 | Không ghi tài liệu như hợp lệ | Báo cần kiểm tra, giữ khả năng đối chiếu trong execution |
| Chạy lại | Cùng chat ID và message ID | Nhận diện bài đã hoàn tất | Không hứa exactly-once; ghi rõ phục hồi khi ghi dở dang |
| Ôn tập | Lệnh đánh dấu ôn kèm ID bài, số thẻ đã ôn và sai | Lưu lượt ôn có thời gian và chat ID | Kiểm tra số lượng và quyền sở hữu |
| Lỗi Google / API | Hết hạn OAuth, quota hoặc timeout | Báo lỗi phù hợp, không thông báo hoàn tất giả | Hướng dẫn kiểm tra execution và chạy lại có kiểm soát |

</frozen-after-approval>

## Code Map

- Hiện trạng: chưa có mã nguồn hay manifest ứng dụng; có các thư mục công cụ trợ lý.
- Đã đọc Brain Index của Obsidian; tìm n8n không có ghi chú kỹ thuật liên quan dự án này.
- Đã chạy `graphify .`: phát hiện 0 tệp hỗ trợ, chưa sinh được graph có node. Không có kiến trúc cũ để kế thừa.
- Máy có Node.js/npm; không tìm thấy Docker qua PATH. Bản đề xuất không cài hoặc chạy n8n local.

## Tasks & Acceptance

**Đã được duyệt triển khai hiện vật local (không gọi API thật, không activation):**
- [x] `workflows/01-tiep-nhan-bai-giang.json` — Telegram nhận file, kiểm tra quyền/loại/kích thước, tải file, gọi xử lý AI, kiểm tra dữ liệu và ghi Sheets; tạo bốn lịch ôn Calendar vào các ngày +1/+3/+7/+14; trả thông báo Telegram chỉ khi đủ bước.
- [x] `workflows/02-nhac-on-va-bao-cao.json` — trigger theo lịch, đọc lịch đến hạn, gửi Telegram và tổng hợp tuần; thống kê dựa trên lượt ôn người học thực sự xác nhận, không suy diễn từ số tin nhắc đã gửi.
- [x] `workflows/03-ghi-nhan-on-tap.json` — nhận sự kiện từ luồng Telegram chính để ghi nhận lệnh ôn; không tạo Telegram Trigger thứ hai tranh webhook của cùng bot.
- [x] `File-5-Quy-trinh-va-huong-dan-cau-hinh.md` — hướng dẫn tạo bot, Google Sheets/OAuth/Calendar, import JSON, gán credential, chat allowlist, chạy thử và khắc phục lỗi; sơ đồ luồng; lịch bàn giao ba ngày; cách xuất bản PDF từ tài liệu.
- [x] `Hop-dong-tich-hop-AI.md` — schema đầu ra, ví dụ minh họa ghi nhãn rõ, nguồn trích dẫn, nhãn cần kiểm tra và điểm bàn giao prompt cho Người 2; không gọi ví dụ là kết quả thật.
- [x] `Bang-du-lieu-mau.csv` — chỉ tạo hàng tiêu đề hoặc dữ liệu minh họa được gắn nhãn; tài liệu File 5 định nghĩa từng tab và khóa liên kết trong Google Sheets.
- [x] `tests/validate-workflows.mjs` — kiểm tra JSON, node/connection, credential không bị nhúng, biểu thức và logic có thể kiểm tra offline; dùng Node.js, không tự giả lập kết quả từ dịch vụ bên ngoài.
- [x] Trong File 5, lập danh sách sáu ảnh thật: tổng quan workflow; Telegram Trigger; phân loại và tải file; node AI với khóa ẩn; ghi Sheets; tạo Calendar cùng execution thành công. Người dùng chụp trên tài khoản đã cấu hình; chỉ hỗ trợ chụp trực tiếp khi có phiên trình duyệt được cho phép.

**Tiêu chí nghiệm thu:**
- Given bộ JSON đã tạo, when chạy kiểm tra offline, then cú pháp JSON hợp lệ, ID node duy nhất và mọi connection trỏ đến node tồn tại.
- Given credential được tự nhập trong n8n, when import và kiểm tra trên phiên bản mục tiêu, then node không bị thiếu loại; ghi rõ phiên bản và lỗi nếu có.
- Given một bài giảng thật đã ẩn danh, when chạy tích hợp có phê duyệt, then có bản ghi tài liệu, thẻ, câu hỏi, bốn sự kiện ôn và phản hồi Telegram; Người 3 chấm nội dung độc lập.
- Given chưa có quyền truy cập dịch vụ, when bàn giao, then nêu rõ chỉ kiểm tra offline và checklist tích hợp còn chờ; không đánh dấu các bước đó đã đạt.

## Design Notes

Google Sheets được chọn để cả đội dễ kiểm tra dữ liệu. Không đưa token Telegram vào URL tự viết nếu có thể dùng node tích hợp. Xác minh schema node theo tài liệu/source chính thức trước khi xuất JSON. Tách nhắc lịch khỏi tiếp nhận để không giữ execution chờ 14 ngày. Nguồn của flashcard gắn với văn bản OCR/transcript, không hứa có timestamp hay số trang nếu nhà cung cấp không trả thông tin đó. Chỉ thống kê thẻ hay sai khi có dữ liệu đánh dấu sai theo từng thẻ; nếu bản đầu chỉ thu số lượng theo bài thì báo cáo giới hạn ở cấp bài.

## Verification

**Đã chạy local ngày 27/11/2026:**
- `node workflow-kit.mjs` — tạo lại ba JSON inactive và CSV header; không gọi mạng.
- `node tests/check-artifacts.mjs` — PASS: Node syntax, hygiene lint không dependency và contract kiểu trường JSON tối thiểu.
- `node --test tests/validate-workflows.mjs` — 36/36 PASS (cấu trúc, biểu thức, mã nhúng, allowlist/private, file guard, schema/quote, lịch, ôn, ledger, receipt và thống kê tự khai).
- `node tests/validate-workflows.mjs` — 36/36 PASS với đúng lệnh trong kế hoạch.
- `node --check tests/validate-workflows.mjs` — PASS.
- `graphify update .` — đã sinh graph có node; lần đầu sau triển khai 147 nodes/211 edges/13 communities, token cost 0/0; CSV không có AST. Graph gồm cả công cụ shared-brain có sẵn, không chỉ workflow. Cuối review AST cập nhật 148 nodes/216 edges/11 communities; cập nhật AST không thay thế tái trích ngữ nghĩa tài liệu.

Không có TypeScript/ESLint được cài/cấu hình; checker tối thiểu không phải n8n runtime typecheck. Chưa import trên n8n Cloud, chưa OAuth/webhook/API/ghi Google và chưa activation. Phiên bản node/schema kiểm theo source/tài liệu chính thức, nhưng phiên bản n8n Cloud thực tế còn chờ người dùng chọn và kiểm import. Sáu ảnh thật và PDF chưa có; File 5 đã có checklist/cách xuất, không giả bằng chứng.

**Hiện vật bổ sung trong phạm vi:** `workflow-kit.mjs` (generator + logic validator), `tests/check-artifacts.mjs` (syntax/lint/field contracts). File 5 ghi rõ thiếu atomic lock của Sheets, cửa sổ lỗi gửi/ledger, phục hồi thủ công, chưa parser PDF và nguồn OCR/transcript chưa kiểm chứng. Học liệu luôn needs_review=true; complete chỉ nghĩa hoàn tất ghi/lịch, không khẳng định đúng nội dung.

## Spec Change Log

- 2026-11-27: Lập bản kế hoạch đề xuất; chưa tạo workflow, chưa triển khai dịch vụ và chưa có sáu ảnh hay số liệu thử nghiệm thật.
- 2026-11-27: Người dùng duyệt stack và triển khai local; đã tạo đủ hiện vật, giữ nguyên khối frozen, không gọi API trả phí/ghi Google/kích hoạt. Lịch cụ thể hóa +1/+3/+7/+14 ngày lịch địa phương lúc 20:00; báo cáo dựa Reviews tự khai cấp bài, không có dữ liệu lỗi từng thẻ. Chờ review độc lập và kiểm thử tích hợp được phép.
- 2026-11-27: Review độc lập yêu cầu vá ba đường biên: lưu biên nhận từng tin trước tin tiếp theo; ưu tiên MIME thực của voice thay vì ép OGG; từ chối card_count lưu trữ không hợp lệ. Giữ nguyên gate/quote validator/ID cố định và phạm vi hiện vật local. Đã vá và chạy lại 36/36 kiểm tra offline đạt; không mở rộng stack hay bỏ giới hạn không exactly-once.
- 2026-11-27: Người dùng định hướng lại: chuyển AI sang Google Gemini hoàn toàn; thay Messenger bằng bản Web frontend (tham khảo D:\LearnFullStack: React + Vite + Tailwind/shadcn-style) hỗ trợ tải bài, lật Flashcard, làm trắc nghiệm; n8n/Google Sheets đóng vai trò backend webhook/lưu trữ và Calendar giữ lịch ôn. Chờ phê duyệt scope để triển khai.

## Suggested Review Order

**Luồng và cấu hình an toàn**

- Bắt đầu từ quy trình tổng thể và trạng thái kiểm chứng.
  [`File-5-Quy-trinh-va-huong-dan-cau-hinh.md:30`](File-5-Quy-trinh-va-huong-dan-cau-hinh.md#L30)
- Kiểm tra gate trước mọi tác dụng phụ và cấu hình mặc định tắt.
  [`workflow-kit.mjs:6`](workflow-kit.mjs#L6)
  [`workflow-kit.mjs:29`](workflow-kit.mjs#L29)

**Học liệu và nguồn**

- Kiểm schema đầu ra và giới hạn chứng minh của trích dẫn.
  [`Hop-dong-tich-hop-AI.md:39`](Hop-dong-tich-hop-AI.md#L39)
  [`workflow-kit.mjs:115`](workflow-kit.mjs#L115)

**Lịch, ôn và phục hồi**

- Đối soát báo cáo tự khai và cửa sổ lỗi chưa có transaction.
  [`workflow-kit.mjs:140`](workflow-kit.mjs#L140)
  [`File-5-Quy-trinh-va-huong-dan-cau-hinh.md:162`](File-5-Quy-trinh-va-huong-dan-cau-hinh.md#L162)

**Kiểm thử và bàn giao**

- Chạy kiểm tra offline; tách biệt bằng chứng chạy tích hợp thật.
  [`tests/validate-workflows.mjs:1`](tests/validate-workflows.mjs#L1)
  [`File-5-Quy-trinh-va-huong-dan-cau-hinh.md:190`](File-5-Quy-trinh-va-huong-dan-cau-hinh.md#L190)
