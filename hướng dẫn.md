# Hướng dẫn dự án và phân công ba thành viên

## 1. Mục tiêu và trạng thái hiện tại

Sinh viên gửi ảnh, PDF hoặc ghi âm cho bot Telegram; hệ thống dự kiến dùng Gemini tạo tóm tắt, flashcard và trắc nghiệm để học trong Telegram Mini App. Người 1 phụ trách tích hợp và vận hành kỹ thuật; ba người còn lại nhận nhiệm vụ ở mục 5.

**Bản hiện tại là nguyên mẫu local, chưa sẵn sàng cho người dùng thật.** Những tuyên bố trước đây rằng hệ thống đã hoàn chỉnh, bảo mật, chạy Mini App thực tế và xóa/hủy link hoàn toàn là chưa được kiểm chứng. Bản build frontend và bài kiểm tra database đơn giản không chứng minh luồng Telegram → Gemini → Mini App hoạt động.

## 2. Cảnh báo bắt buộc trước khi chạy

1. **Token Telegram từng được đưa vào hội thoại và lưu trong ghi chú Obsidian. Coi token đó đã lộ: chủ bot cần thu hồi/đổi token qua BotFather**, rồi tự cập nhật token mới trong `D:\LearnFullStack\StudyBackend\.env`. Không dán token mới vào chat, ảnh, báo cáo, Git hoặc tài liệu. Bản ghi nhớ cũ có thể còn chứa token; không chia sẻ ghi chú đó.
2. **Không đưa backend ra Internet hoặc nạp dữ liệu cá nhân:** `server.js:18–45` hiện bật CORS rộng và API đọc/xóa theo user ID chưa xác thực; người khác có thể truy cập hoặc xóa dữ liệu nếu biết/đoán ID. Frontend đang dùng `initDataUnsafe` và query string, không xác minh chữ ký Telegram ở server. Cần sửa và kiểm thử xác thực Mini App, phân quyền theo chủ sở hữu trước triển khai.
3. `/xoa` và nút xóa chưa chứng minh thu hồi phiên/link cũ; URL hiện gắn user ID và có thể trỏ lại tài khoản khi có dữ liệu mới. Chỉ thử với dữ liệu giả và bản sao database. Trước xóa dữ liệu thật cần yêu cầu xác nhận cụ thể và kiểm tra backup.
4. `FRONTEND_URL` mặc định localhost; Mini App thực tế cần URL HTTPS truy cập được từ thiết bị Telegram. Frontend hiện gọi backend bằng `localhost:5000`, nên điện thoại không tự kết nối được máy chủ của bạn. Cần cấu hình đường dẫn API phù hợp và bảo vệ backend trước khi thử từ xa.
5. Gemini chưa được kiểm thử thực tế; mã hiện dùng model ID cố định và có chế độ demo khi thiếu key. Người 2 phải xác minh model còn hỗ trợ, giới hạn file và cấu hình key; không dùng kết quả demo làm bằng chứng AI hoạt động.
6. Không gửi tài liệu thật, dữ liệu nhạy cảm, gọi API có phí, mở webhook/cổng công khai hoặc kích hoạt bot trước khi chủ tài khoản phê duyệt.

## 3. Vị trí và chạy kiểm tra local

| Thành phần | Vị trí |
|---|---|
| Backend, bot, cấu hình riêng | `D:\LearnFullStack\StudyBackend` |
| Database JSON khi được tạo | `D:\LearnFullStack\StudyBackend\data\study_database.json` |
| Giao diện | `D:\_Project\ProjectNhom\frontend` |
| Workflow n8n cũ | `D:\_Project\ProjectNhom\workflows` — không mặc định là backend của Mini App hiện tại |

Cài dependencies nếu chưa có, từ từng thư mục tương ứng: `npm install`. Kiểm tra giao diện bằng `npm run build` tại `frontend`. Kiểm tra cú pháp backend bằng `node --check server.js` và `node --check telegramBot.js` tại `StudyBackend`.

**Không chạy `node tests/test-db.mjs` trên database đang có dữ liệu thật:** test dùng ID cố định, có thao tác xóa và ghi database thật. Chỉ chạy sau khi cách ly đường dẫn dữ liệu và xác nhận test không ảnh hưởng dữ liệu người dùng.

Khi các vấn đề bảo mật đã được xử lý, chủ tài khoản có thể tự điền `TELEGRAM_BOT_TOKEN`, `GEMINI_API_KEY`, `PORT` và `FRONTEND_URL` trong `.env`. Không đưa giá trị bí mật vào file này. Chạy `npm start` ở `StudyBackend` **sẽ khởi động bot và kết nối Telegram**, nên chỉ thực hiện sau khi được phép. `npm run dev` trong `frontend` khởi động Vite local, không chứng minh Mini App trên điện thoại hoạt động.

## 4. Luồng thử nghiệm dự kiến sau khi được phép

1. Dùng tài khoản thử nghiệm và tệp mẫu không chứa dữ liệu cá nhân; gửi từng loại ảnh, PDF và âm thanh vào chat riêng với bot.
2. Theo dõi phản hồi bot, mở Mini App, kiểm tra bài học, thẻ, trắc nghiệm và trích đoạn nguồn. Đối chiếu trực tiếp tài liệu gốc: trích dẫn AI không tự chứng minh chính xác.
3. Thử các lệnh hiện có `/start`, `/app`, `/thongke`, `/xoa`, `/help`. Lệnh xóa chỉ thử trên tài khoản/dữ liệu thử nghiệm đã được phép.
4. Ghi thời điểm, phiên bản, loại file, kết quả thực, lỗi và bằng chứng đã che bí mật. Không dùng số liệu demo, thời gian ước lượng hoặc ảnh giả trong hồ sơ.

## 5. Phân công ba người còn lại

### Người 2 — AI, prompt và API

- **Ngày 1:** Kiểm tra tài liệu Gemini hiện hành, model có thể sử dụng, định dạng/giới hạn file, quyền dữ liệu và chi phí; phối hợp Người 1 xác định schema đầu ra. Không chia sẻ key.
- **Ngày 2:** Viết prompt chép/đọc nguồn và prompt tóm tắt, flashcard, **5–10 câu trắc nghiệm**, kèm trích đoạn nguồn và nhãn “cần kiểm tra”; ghi rõ thay đổi từng phiên bản vào **File 3 — Prompt Log**. Đối chiếu schema với Người 1; số câu trong nguyên mẫu hiện tại chưa khớp yêu cầu cuộc thi.
- **Ngày 3:** Hoàn thiện **File 4 — Bản kê khai công cụ/API**, model thực dùng, mục đích, chi phí/quyền riêng tư và hạn chế. Bàn giao prompt, schema, các trường hợp thiếu nguồn và minh chứng kiểm thử cho Người 1 và 3.
- **Nghiệm thu:** Prompt Log có phiên bản, lý do thay đổi và kết quả thật; File 4 không chứa bí mật; không khẳng định quote chính xác khi chưa đối chiếu nguồn.

### Người 3 — Dữ liệu và kiểm thử

- **Ngày 1:** Chuẩn bị dữ liệu giảng dạy thật được phép sử dụng, đã ẩn danh; chọn tối thiểu một mẫu phù hợp mỗi loại muốn công bố; chỉ gửi lên dịch vụ sau khi có phê duyệt.
- **Ngày 2:** Bấm giờ quy trình thủ công theo cùng phạm vi nội dung; phối hợp Người 1 chạy hệ thống thật sau khi khắc phục bảo mật. Đối chiếu transcript/OCR, nguồn, từng thẻ và đáp án; ghi cả lỗi và trường hợp không xử lý được.
- **Ngày 3:** Hoàn thành **File 6 — Dữ liệu thử nghiệm & kết quả**: mô tả mẫu, cách đo, bảng thời gian, số câu/thẻ đúng trên tổng được chấm, tiêu chí đúng và hạn chế. Bàn giao số liệu kiểm chứng cho Người 4 điền File 1.
- **Nghiệm thu:** Mọi số có nguồn và phép tính rõ; không tính dữ liệu mock là kết quả thật; không công bố thông tin cá nhân hoặc khóa.

### Người 4 — Điều phối, hồ sơ và video

- **Ngày 1:** Chốt timeline ba ngày, tiêu chí hoàn thành, theo dõi các phụ thuộc: Người 1 hoàn thiện bảo mật/tích hợp; Người 2 chốt prompt; Người 3 chuẩn bị dữ liệu.
- **Ngày 2:** Thu kết quả kiểm thử thật, kiểm tra quyền dùng dữ liệu; theo dõi rủi ro về tài khoản, API, triển khai HTTPS và bằng chứng 6 ảnh cấu hình đã che bí mật.
- **Ngày 3:** Điền thông tin đội, số liệu đã xác minh và link video vào **Hồ sơ Mẫu 2 / File 1**, xuất PDF **không quá 12 trang**; quay và dựng video demo **không quá 7 phút**; kiểm tra âm thanh, hiển thị Mini App và che bí mật trước khi nộp.
- **Nghiệm thu:** Hồ sơ và video tuân thủ giới hạn, chỉ trình bày tính năng đã chạy thật; Người 4 chịu trách nhiệm nộp bài.

## 6. Bàn giao và phụ thuộc

- Người 1: sau khi khắc phục các rủi ro mục 2, bàn giao cấu hình, workflow/kiến trúc thực tế và 6 ảnh thật trong File 5; nếu đã chuyển từ n8n sang backend Node, phải ghi đúng kiến trúc và kiểm tra quy định cuộc thi.
- Người 2 → Người 1, 3: prompt/schema được duyệt và giới hạn API.
- Người 3 → Người 4: bảng đo và số liệu đã kiểm chứng.
- Người 4: tập hợp File 1, 3, 4, 5, 6 và video; không công bố tính năng chưa thử nghiệm.
