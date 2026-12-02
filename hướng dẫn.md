# Hướng Dẫn Cài Đặt & Chạy Dự Án StudyAI (BotFlashcard)

> **Lưu ý:** Dự án này được viết bằng **Node.js (Express)** và **React (Vite + Tailwind CSS)** — sử dụng trình quản lý gói **`npm`** (không cần cài Python hay `pip`).

---

## Bước 1: Cài đặt phần mềm nền tảng

1. **Node.js (bản 18 trở lên — bắt buộc):**
   - Tải tại: https://nodejs.org (chọn bản **LTS**).
   - Cài đặt bình thường (Next → Next → Finish). Node.js sẽ tự đi kèm `npm`.
2. **Git (tùy chọn, dùng để kéo/đẩy code):** https://git-scm.com
3. **Ngrok (chỉ cần khi muốn mở Mini App trực tiếp trên điện thoại Telegram bằng link HTTPS):**
   - Tải tại: https://ngrok.com/download

---

## Bước 2: Cài toàn bộ thư viện tự động bằng `requires.bat`

### Cách 1: Chạy tự động 1-click (Khuyến nghị trên Windows)
1. Mở thư mục gốc của dự án `BotFlashcard`.
2. **Click đúp vào file `requires.bat`**.
3. Script sẽ tự động làm đủ 4 việc:
   - Kiểm tra Node.js & npm.
   - Cài toàn bộ thư viện cho **Backend** (`backend/node_modules`).
   - Cài toàn bộ thư viện cho **Frontend** (`frontend/node_modules`).
   - Build sẵn bản giao diện tối ưu (`frontend/dist`) và **tự copy `backend/.env.example` thành `backend/.env`** nếu máy bạn chưa có.

### Cách 2: Cài thủ công bằng Terminal (nếu không dùng `requires.bat`)
Mở PowerShell / CMD tại thư mục gốc dự án rồi chạy lần lượt:
```bash
cd backend
npm install

cd ../frontend
npm install
npm run build
```

---

## Bước 3: Chỉnh sửa file `.env.example` thành `.env` và điền Key

### 3.1. Tạo file `backend/.env` từ `backend/.env.example`
- Nếu bạn đã chạy `requires.bat`, file `backend/.env` đã được tạo sẵn.
- Nếu làm thủ công:
  - Vào thư mục `backend/`.
  - **Copy** file `.env.example` rồi **đổi tên bản copy thành `.env`** (giữ nguyên `.env.example` để làm mẫu).
  - Hoặc chạy nhanh bằng Terminal:
    ```bash
    copy backend\.env.example backend\.env
    ```

---

### 3.2. Cách lấy **Telegram Bot Token** (`TELEGRAM_BOT_TOKEN`)
1. Mở ứng dụng **Telegram**, tìm kiếm **`@BotFather`** (tài khoản có dấu tích xanh chính thức).
2. Nhấn **Start** rồi gửi lệnh:
   ```text
   /newbot
   ```
3. Nhập **tên hiển thị** cho bot (ví dụ: `StudyAI Flashcard`).
4. Nhập **username** cho bot — bắt buộc kết thúc bằng chữ `bot` (ví dụ: `studyai_flashcard_bot`).
5. `@BotFather` sẽ gửi lại đoạn **HTTP API Token** có dạng:
   ```text
   1234567890:AAHxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```
   → Copy chính xác chuỗi này để dán vào `TELEGRAM_BOT_TOKEN`.

---

### 3.3. Cách lấy **Google Gemini API Key** (`GEMINI_API_KEY`)
1. Truy cập **Google AI Studio**: https://aistudio.google.com/apikey
2. Đăng nhập bằng tài khoản Google (Gmail).
3. Bấm nút **Create API key** → chọn project (hoặc tạo mới) → bấm **Copy**.
4. Chuỗi API Key có dạng:
   ```text
   AIzaSyxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```
   → Copy chuỗi này để dán vào `GEMINI_API_KEY`.

---

### 3.4. Điền thông tin vào file `backend/.env`
Mở file `backend/.env` bằng Notepad hoặc VS Code và sửa lại các giá trị sau:

```ini
# Telegram Bot Token (Dán token lấy từ @BotFather ở bước 3.2)
TELEGRAM_BOT_TOKEN=1234567890:AAHxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# Google Gemini API Key (Dán key lấy từ Google AI Studio ở bước 3.3)
GEMINI_API_KEY=AIzaSyxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# Môi trường chạy:
# - production: chế độ chạy thật (bật bảo mật xác thực Telegram & token)
# - development: chế độ phát triển thử nghiệm trên máy tính
NODE_ENV=production

# Cổng chạy Server (phục vụ chung cả Backend API lẫn Mini App)
PORT=5000

# Đường dẫn giao diện Mini App:
# - Nếu chỉ test trên máy tính: http://localhost:5000
# - Nếu mở Mini App trên điện thoại Telegram: dán link HTTPS từ Ngrok (ví dụ bên dưới)
FRONTEND_URL=https://ten-mien-cua-ban.ngrok-free.dev
```

> **Cảnh báo bảo mật:** Tuyệt đối **không chia sẻ** file `backend/.env` lên GitHub, ảnh chụp màn hình hay nhóm chat. File `.gitignore` đã tự chặn không cho commit `backend/.env`.

---

## Bước 4: Cấu hình link HTTPS để mở Mini App trên điện thoại Telegram *(tùy chọn)*

Telegram **bắt buộc** Mini App phải chạy qua đường dẫn **HTTPS**.

1. Đăng ký tài khoản miễn phí tại https://ngrok.com.
2. Vào mục **Domains** để tạo 1 tên miền tĩnh miễn phí (dạng `xxx.ngrok-free.dev`).
3. Lấy **Authtoken** trên trang Ngrok rồi chạy 1 lần trong Terminal:
   ```bash
   ngrok config add-authtoken <AUTHTOKEN_CUA_BAN>
   ```
4. Dán link `https://xxx.ngrok-free.dev` vào dòng `FRONTEND_URL=` trong file `backend/.env` và sửa lại domain tương ứng trong file `start-bot.bat` (dòng `ngrok http 127.0.0.1:5000 --url=...`).
5. Khi chạy bot, bot sẽ **tự động đăng ký nút "📖 Mở Mini App"** ở góc dưới khung chat Telegram.

---

## Bước 5: Khởi động hệ thống

### Cách 1: Chạy 1-click trên Windows (Chế độ Production — 1 cổng 5000)
- Click đúp vào file **`start-bot.bat`** ở thư mục gốc.
- Hệ thống tự chạy chung **Backend API + Telegram Bot + Giao diện Mini App** trên cổng **`5000`** và mở đường hầm Ngrok trỏ thẳng vào cổng `5000`.

### Cách 2: Chạy thủ công trên máy tính (không cần Ngrok)
```bash
cd backend
node server.js
```
Sau đó mở trình duyệt tại: **http://localhost:5000**

*(Nếu bạn đang chỉnh sửa giao diện Frontend và cần Hot Reload, mở thêm 1 Terminal khác chạy `cd frontend && npm run dev` rồi truy cập `http://localhost:3000`.)*

---

## Bước 6: Sử dụng Bot Telegram

Gửi trực tiếp **ảnh bài tập/bảng (JPG/PNG)**, **slide/tài liệu (PDF)** hoặc **file ghi âm (MP3/M4A/WAV ≤ 20MB)** vào chat với bot. AI sẽ tự phân tích và tạo Flashcard + Tóm tắt.

| Lệnh | Chức năng |
| :--- | :--- |
| `/start` hoặc `/app` | Mở Mini App ôn tập Flashcard & Tóm tắt |
| `/thongke` | Xem số bài học, tiến độ thuộc bài (SRS) và chuỗi ngày học |
| `/chiase` | Tạo link chia sẻ chỉ-xem cho cả lớp / nhóm học |
| `/nhacon` | Bật/tắt nhắc ôn bài tự động theo lịch SRS (`/nhacon bat` hoặc `/nhacon tat`) |
| `/xoa` | Xóa toàn bộ dữ liệu học liệu để bắt đầu lại |
| `/help` | Xem hướng dẫn nhanh ngay trên Telegram |

---

## Xử lý nhanh một số lỗi hay gặp

- **Lỗi `'node' is not recognized`:** Máy chưa cài Node.js hoặc chưa mở lại cửa sổ Terminal sau khi cài.
- **Bot báo chế độ giả lập Demo:** Bạn chưa thay `YOUR_GEMINI_API_KEY_HERE` trong `backend/.env` bằng API Key thật, hoặc chưa khởi động lại server sau khi sửa `.env`.
- **Nút Mở Mini App không hiện trong Telegram:** Kiểm tra `FRONTEND_URL` trong `backend/.env` đã bắt đầu bằng `https://` chưa (Telegram không cho gắn link `http://localhost` vào nút Mini App).
- **Vừa sửa giao diện Frontend nhưng cổng 5000 chưa đổi:** Chạy lại `cd frontend && npm run build` để cập nhật bản build mới trong `frontend/dist`.
