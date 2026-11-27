# Shared Brain cho Kilo, Antigravity và Codex

Workspace này dùng một MCP server cục bộ để ba coding agent đọc và ghi cùng một luồng hội thoại. Dữ liệu nằm tại `.shared-brain/data/` và không được commit lên Git.

## Cách dùng

1. Mở đúng thư mục `D:\_Project\ProjectNhom` trong Kilo Code, Antigravity hoặc Codex.
2. Khởi động lại cửa sổ/agent sau lần cài đầu tiên để công cụ nạp MCP mới.
3. Bắt đầu chat bình thường. `AGENTS.md` yêu cầu agent đọc luồng đang hoạt động và ghi checkpoint sau mỗi phần việc có ý nghĩa.
4. Khi đổi công cụ, nói `tiếp tục hội thoại đang làm`. Agent mới sẽ gọi `brain_resume` và tiếp tục từ checkpoint gần nhất.

Các thao tác hữu ích có thể yêu cầu agent thực hiện:

- `Tạo shared thread mới tên checkout-redesign.`
- `Chuyển active thread sang checkout-redesign.`
- `Liệt kê các shared thread.`
- `Tìm trong shared brain quyết định về database.`

## Giới hạn

MCP không được phép đọc ngược toàn bộ transcript riêng trong giao diện của Kilo, Antigravity hoặc Codex. Vì vậy, hệ thống chia sẻ checkpoint có cấu trúc và các tin nhắn quan trọng, không sao chép âm thầm mọi đoạn chat. Cách này giảm rò rỉ dữ liệu và tránh phình context.

## Kiểm tra

```powershell
Set-Location shared-brain
npm test
```

Các file tích hợp:

- Kilo Code: `.kilo/kilo.jsonc`
- Antigravity: `.agents/mcp_config.json`
- Codex: `.codex/config.toml`
- Quy tắc chung: `AGENTS.md`

Nếu di chuyển workspace sang đường dẫn khác, hãy cập nhật đường dẫn tuyệt đối trong ba file cấu hình trên và đăng ký lại Antigravity bằng `agy mcp add`.

