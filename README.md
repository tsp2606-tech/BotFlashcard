# 📚 StudyAI - Telegram Bot & Mini App Ôn Thi Thông Minh

> **Hệ thống tạo Flashcard & Tóm tắt bài giảng tự động từ tài liệu học tập (Slide PDF, ảnh chụp bài giảng, ghi âm) bằng Google Gemini AI kết hợp Telegram Mini App.**

---

## 🌟 Tính Năng Nổi Bật

- 🤖 **Phân tích tài liệu đa phương tiện bằng AI:** Gửi trực tiếp file slide bài giảng (PDF), ảnh chụp bảng/bài tập (JPG/PNG), hoặc file ghi âm (MP3/M4A/WAV) vào bot Telegram.
- ⚡ **Tự động trích xuất học liệu:** Google Gemini AI tự động tóm tắt ý chính kèm trích đoạn nguồn và sinh bộ thẻ **Flashcard lật 2 mặt kèm 4 phương án lựa chọn**.
- 📱 **Telegram Mini App tối ưu di động & chế độ Sáng/Tối:** Giao diện tối ưu cho điện thoại với font tiếng Việt **Be Vietnam Pro**, hỗ trợ chuyển đổi chế độ **Sáng / Tối** dịu mắt.
- 🔐 **Bảo mật & Chống ghi đè dữ liệu:** Xác thực API bằng chữ ký HMAC-SHA256 (`Telegram.WebApp.initData` và token ký cho link ôn tập), hàng đợi ghi tuần tự + ghi file nguyên tử kèm bản sao lưu `.bak`.
- 🔄 **Chống nghẽn & Tối ưu Gemini 3-series:** Điều phối đa mô hình theo quota (`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3.8-flash`), `responseSchema` + `thinkingLevel: low`, tự động cooldown `429/503`, Files API cho file > 8 MB và retry có kiểm soát.
- 💻 **Triển khai gọn nhẹ trên 1 cổng duy nhất (Port 5000):** Backend Express phục vụ trực tiếp bản build `frontend/dist`, chạy nhanh và dễ triển khai qua `start-bot.bat` + Ngrok/Cloudflare.

---

## 🏗️ Cấu Trúc Dự Án

```
BotFlashcard/
├── backend/                  # Máy chủ Node.js Express & Telegram Bot Polling
│   ├── data/                 # Cơ sở dữ liệu JSON lưu trữ học liệu
│   ├── db.js                 # Hàng đợi ghi tuần tự, atomic write & backup
│   ├── geminiService.js      # Kết nối và gọi Google Gemini API
│   ├── telegramAuth.js       # Xác thực HMAC Telegram initData & study token
│   ├── server.js             # Express API Server + phục vụ frontend/dist (Port 5000)
│   ├── telegramBot.js        # Logic điều khiển Telegram Bot & Mini App
│   ├── .env.example          # Mẫu cấu hình biến môi trường
│   └── package.json
│
├── frontend/                 # Giao diện Telegram Mini App (React + Vite + Tailwind v4)
│   ├── src/
│   │   ├── components/       # Các component Flashcard, Upload
│   │   ├── App.jsx           # Logic chính, theme Sáng/Tối & Telegram WebApp SDK
│   │   └── mockData.js       # Dữ liệu mẫu demo
│   ├── vite.config.js        # Cấu hình Vite, Proxy & Server
│   └── package.json
│
├── start-bot.bat             # Khởi động nhanh toàn bộ hệ thống (Production 1 cổng)
├── .gitignore                # Chặn các file bảo mật và thư mục rác
└── README.md
```

---

## 🚀 Hướng Dẫn Cài Đặt & Chạy Dự Án

### 1. Yêu cầu hệ thống
- Đã cài đặt **Node.js** (Khuyến nghị phiên bản 18+ trở lên).
- Đã cài đặt **Git**.

---

### 2. Cài đặt thư viện dependencies

Mở Terminal tại thư mục gốc của dự án:

```bash
# 1. Cài đặt thư viện cho Backend
cd backend
npm install

# 2. Cài đặt thư viện cho Frontend
cd ../frontend
npm install
```

---

### 3. Cấu hình biến môi trường (.env)

Vào thư mục `backend/`, copy file `.env.example` thành `.env`:

```bash
cd backend
cp .env.example .env
```

Mở file `.env` và điền thông tin của bạn:

```ini
# Token bot Telegram (Lấy từ @BotFather)
TELEGRAM_BOT_TOKEN=YOUR_TELEGRAM_BOT_TOKEN

# API Key Google Gemini (Lấy miễn phí từ https://aistudio.google.com)
GEMINI_API_KEY=YOUR_GEMINI_API_KEY

# Cổng Backend
PORT=5000

# Đường dẫn Frontend:
# - Nếu chạy thử trên máy tính: http://localhost:3000
# - Nếu chạy Mini App trên Telegram: Điền link HTTPS (ví dụ từ Ngrok hoặc Cloudflare Tunnel)
FRONTEND_URL=http://localhost:3000
```

> ⚠️ **LƯU Ý BẢO MẬT:** Không bao giờ commit file `.env` chứa token và API key thật lên Git! File `.env` đã được cấu hình trong `.gitignore`.

---

## 🌐 Cấu Hình Chạy Telegram Mini App (Treo máy tại nhà)

Telegram **bắt buộc** Mini App phải chạy qua đường link bảo mật **HTTPS**. Để treo máy tính cá nhân làm server cho Mini App:

### Bước 1: Tạo tên miền tĩnh miễn phí với Ngrok
1. Đăng ký tài khoản miễn phí tại [ngrok.com](https://ngrok.com).
2. Vào mục **Cloud Edge ➔ Domains** để nhận 1 tên miền tĩnh miễn phí (ví dụ: `your-domain.ngrok-free.dev`).
3. Cài đặt Ngrok trên máy tính và lưu AuthToken:
   ```bash
   ngrok config add-authtoken <TOKEN_CỦA_BẠN>
   ```

### Bước 2: Cập nhật FRONTEND_URL trong `.env`
Mở `backend/.env` và sửa dòng `FRONTEND_URL`:
```ini
FRONTEND_URL=https://your-domain.ngrok-free.dev
```

### Bước 3: Đăng ký nút Mini App trong @BotFather
1. Nhắn tin cho **[@BotFather](https://t.me/BotFather)** trên Telegram, gõ lệnh:
   ```
   /newapp
   ```
2. Chọn con bot của bạn.
3. Điền các thông tin: Tên ứng dụng, mô tả ngắn, tải lên ảnh bìa (640x360 px), bỏ qua video demo bằng `/empty`.
4. Khi BotFather yêu cầu **Web App URL**, dán đường link HTTPS của bạn vào:
   ```
   https://your-domain.ngrok-free.dev
   ```
5. Đặt tên rút gọn (short name), ví dụ: `app`.

---

## ⚡ Cách Khởi Động Hệ Thống

### Cách 1: Khởi động nhanh bằng 1 click (Khuyến nghị trên Windows)
Chỉ cần **click đúp vào file `start-bot.bat`** ở thư mục gốc. Script sẽ tự động:
1. Build bản production của Frontend (`frontend/dist`) nếu chưa có.
2. Khởi chạy **1 server duy nhất (Port 5000)** phục vụ cả Backend API, Telegram Bot và Mini App.
3. Mở đường hầm Ngrok trỏ thẳng tới cổng `5000`.

### Cách 2: Khởi động thủ công bằng Terminal

- **Chế độ Production (1 cổng duy nhất 5000):**
  ```bash
  cd frontend && npm run build
  cd ../backend && node server.js
  ngrok http 127.0.0.1:5000 --url=https://your-domain.ngrok-free.dev
  ```

- **Chế độ Phát triển (Dev với Hot Reload trên cổng 3000):**
  ```bash
  # Terminal 1 (Backend cổng 5000)
  cd backend && npm run dev

  # Terminal 2 (Frontend cổng 3000, tự proxy /api sang 5000)
  cd frontend && npm run dev
  ```

---

## 📱 Các Lệnh Điều Khiển Trong Bot Telegram

| Lệnh | Chức năng |
| :--- | :--- |
| **`/start`** hoặc **`/app`** | Chào mừng và mở Mini App học tập |
| **`/thongke`** | Báo cáo tổng số bài học, thẻ Flashcard và ý Tóm tắt hiện có |
| **`/xoa`** | Xóa sạch toàn bộ học liệu để nạp bài học mới từ đầu |
| **`/help`** | Xem menu hướng dẫn chi tiết cách dùng bot |
| **Gửi file (PDF / Ảnh / Âm thanh)** | Tự động kích hoạt Gemini AI phân tích và thêm vào Mini App |

---

## 🛡️ Giấy Phép & Bản Quyền

Dự án phát triển phục vụ mục đích học tập và ôn thi thông minh. Bạn có thể tự do fork, tùy biến và triển khai cho cộng đồng học sinh, sinh viên.
