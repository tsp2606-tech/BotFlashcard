---
title: 'File 5 — Quy trình và hướng dẫn cấu hình trợ lý ôn tập'
owner: 'Người 1 — n8n workflow'
date: 2026-11-27
status: 'Bàn giao hiện vật local; chờ kiểm thử tích hợp có phê duyệt'
---

# File 5 — Trợ lý ôn tập tự động

## 1. Phạm vi và trạng thái trung thực

Stack đã được duyệt: n8n Cloud, Telegram Bot, Google Sheets, Google Calendar, OpenAI Whisper và Claude API. Bộ này là **template import được về mặt cấu trúc JSON**, chưa được import trên tài khoản n8n cụ thể. Không có credential, không kích hoạt, không gọi AI trả phí, không gửi file thật, không ghi Google và không có ảnh hay kết quả end-to-end thật.

Người 1 chịu trách nhiệm nối workflow, bảo mật credential, cấu hình và đối soát execution. Người 2 sở hữu/duyệt prompt; prompt trong bộ chỉ là bản tích hợp khởi đầu, không thay thế Prompt Log hay bản kê khai API. Người 3 đánh giá chất lượng độc lập sau khi được phép chạy bài thật đã ẩn danh. Không làm File 1/3/4/6, video, hồ sơ hoặc nộp bài; không thêm Drive/Notion/Anki.

### Hiện vật

| Đường dẫn | Vai trò |
|---|---|
| `workflows/01-tiep-nhan-bai-giang.json` | Một Telegram Trigger; kiểm tra chat/file, route `/on`, chống phát lại, chép/đọc nguồn, tạo học liệu, lưu và tạo lịch |
| `workflows/01-web-gemini-ingest.json` | Webhook Trigger nhận file trực tiếp từ Web App; dùng Google Gemini 1.5 Flash tạo Flashcard/MCQ có trích nguồn |
| `workflows/02-nhac-on-va-bao-cao.json` | 20:00 mỗi ngày: nhắc đến hạn, thứ Hai thêm báo cáo 7 ngày |
| `workflows/03-ghi-nhan-on-tap.json` | Sub-workflow nhận lệnh ôn từ 01; không có Telegram Trigger |
| `frontend/` | Ứng dụng Web (React + Vite + Tailwind): lật Flashcard 3D, làm trắc nghiệm MCQ, tải bài giảng |
| `Hop-dong-tich-hop-AI.md` | Hợp đồng dữ liệu, nguồn, schema và bàn giao Người 2 |
| `Bang-du-lieu-mau.csv` | Một dòng tiêu đề chung; không có dữ liệu cá nhân hay kết quả giả |
| `workflow-kit.mjs` | Hàm kiểm tra dùng chung và generator local không gọi mạng |
| `tests/validate-workflows.mjs` | Test cấu trúc, mã nhúng, biểu thức, quy tắc offline |
| `tests/check-artifacts.mjs` | Syntax, hygiene lint và kiểm tra kiểu trường JSON tối thiểu |
| `plan.md` | Kế hoạch; khối frozen giữ nguyên |

## 2. Sơ đồ và quy trình

```mermaid
flowchart TD
    T[Telegram Trigger: message, download=false] --> G[Private chat + allowlist + liveEnabled]
    G --> R{Lệnh /on?}
    R -->|Có| W3[03: kiểm tra chủ bài + số thẻ + trùng lượt]
    W3 --> RV[Reviews → Telegram xác nhận]
    R -->|Không| F[Kiểm tra MIME, dung lượng, 1 file]
    F --> D[Lessons: kiểm tra lesson_id]
    D -->|Bài mới| P[Ghi processing]
    D -->|complete hoặc processing| STOP[Dừng; thông báo trùng/phục hồi thủ công]
    P --> DL[Telegram File Get bằng credential tích hợp]
    DL --> B[Kiểm tra bytes và chữ ký file]
    B --> A{Âm thanh?}
    A -->|Có| WH[Whisper → source_text]
    A -->|Không| OCR[Claude đọc ảnh/PDF → source_text]
    WH --> GEN[Claude tạo JSON từ source_text]
    OCR --> GEN
    GEN --> VAL[Kiểm schema, số MCQ, quote là substring nguồn]
    VAL --> SH[Lessons + Cards + Questions]
    SH --> CA[4 Calendar events + 4 Schedule rows]
    CA --> DONE[Lessons complete → Telegram xác nhận]
    GEN -. lỗi .-> ERR[Thông báo chưa hoàn tất → Stop and Error]
    SH -. lỗi .-> ERR
    CA -. lỗi .-> ERR
    CR[02: lịch 20:00] --> READ[Đọc Lessons, Schedule, Reviews, Deliveries]
    READ --> N[Nhắc chưa gửi; thứ Hai tổng hợp tự khai]
    N --> LOOP[Loop Over Items: batchSize=1]
    LOOP -->|loop output 1| SEND[Telegram → kiểm biên nhận → Save Deliveries → kiểm lưu]
    SEND --> LOOP
```

**01 — tiếp nhận:** mỗi tin/file là một bài; album bị từ chối. Khóa bài `l<chat_id>m<message_id>`; không coi cùng nội dung ở tin nhắn khác là cùng bài. Kiểm tra quyền diễn ra trước mọi đọc Sheets, tải file và API. Ghi trạng thái `processing` trước tải/AI để ngăn tự chạy lại sau lỗi. Dữ liệu AI chỉ được ghi sau khi schema và trích đoạn đạt kiểm tra. Tạo lần lượt bốn sự kiện, mỗi sự kiện được xác nhận ID rồi ghi Schedule. Chỉ sau khi đủ các bước mới đổi `complete` và gửi xác nhận.

**02 — nhắc và báo cáo:** cron `0 0 20 * * *` theo `Asia/Ho_Chi_Minh`. Native Loop Over Items (`splitInBatches` v3, batchSize=1, reset=false) đưa từng thông báo qua gửi → kiểm biên nhận đúng chat → ghi ledger → kiểm receipt lưu rồi mới quay về **input 0** của loop. Source chính thức xác nhận **output 0=done** (để trống), **output 1=loop** (nối Send notification). Code receipt dùng `$('Notification loop').itemMatching(0)` và pairedItem để chọn đúng thông báo của lần lặp, không dùng `.first()` hay toàn batch. Bản ghi Schedule đến hạn và chưa có Deliveries được gửi một lần theo ledger; nếu đã có lượt ôn tự khai sau giờ đến hạn thì bỏ nhắc đó. `complete` là đã đủ thao tác, **không phải nội dung đã đúng**. Chỉ nhắc bài complete thuộc allowlist hiện tại. Thứ Hai, thống kê cửa sổ 7×24 giờ tại thời điểm chạy; không phải tuần ISO. Dữ liệu ôn được khử trùng theo row_key và lọc chủ bài/số đếm hợp lệ. Báo lượt ôn, tổng lượt-thẻ đã ôn/sai và các ID bài có tổng sai cao, không bịa thẻ cụ thể hay sai. Một thẻ có thể được đếm nhiều lượt; không gọi tỷ lệ này là độ chính xác kiểm tra hay năng lực học tập. Chưa có ôn thì nói chưa có dữ liệu, không coi nhắc đã gửi là ôn thành công.

**03 — ghi nhận:** `/on ID_BAI SO_THE_DA_ON SO_THE_SAI`; ví dụ minh họa `/on l123m10 3 1`. Số nguyên, 1–30 đã ôn và không vượt card_count; 0≤sai≤đã ôn. Bài phải complete, thuộc đúng chat. Khóa lượt `r<chat_id>m<message_id>`; gửi lại cùng tin không cộng nữa; gửi tin mới là lượt mới, kể cả cùng số liệu. Đây là tự khai cấp bài, không phải chấm đáp án hay ghi đúng/sai từng thẻ. Không có ôn qua callback, không có slash-command `/start` riêng; văn bản khác nhận hướng dẫn.

## 3. Điều kiện tiên quyết và cổng cho phép

- Người dùng tự có n8n Cloud, tài khoản Google, Telegram và tài khoản API với ngân sách; không cần Docker/local n8n.
- Dùng bot riêng cho thử nghiệm, Sheet và Calendar riêng; không dùng dữ liệu thật hoặc thông tin định danh trong lần đầu.
- JSON đều `active:false`; config mặc định `liveEnabled:false`, `allowedChatIds:[]`, ID tài nguyên là `REPLACE_*`. Gate mặc định không cho truy cập dịch vụ ở downstream.
- **Cổng config không chặn n8n tự gọi kiểm tra credential, metadata dropdown hoặc đăng ký webhook khi bấm Test/Publish.** Chỉ import/đọc local không tương đương cho phép các thao tác đó. Xin xác nhận riêng trước OAuth/Test credential/Test trigger/Execute/Publish, chi phí API, gửi dữ liệu và ghi Google.
- Không đưa khóa vào chat, workflow JSON, Git, Obsidian, ảnh hoặc biến URL. Credential UI của n8n là nơi nhập bí mật.
- Chưa có phiên bản n8n Cloud được người dùng chọn. Loại node/typeVersion tham chiếu: Code 2, If 1, Telegram 1.2, Telegram Trigger 1.3, HTTP Request 4.2, Sheets 4.7, Calendar 1.3, Execute Workflow 1.3, Execute Workflow Trigger 1.1, Schedule 1.2, Loop Over Items/Split in Batches 3, Stop and Error 1. Đây là **phiên bản schema node**, không phải phiên bản sản phẩm n8n đã kiểm thử. Nếu instance thiếu schema, cập nhật instance hoặc tạo lại node tương đương và chạy lại kiểm tra trước khi dùng.

## 4. Tạo Telegram Bot và allowlist

1. Trong Telegram mở BotFather chính thức, tạo bot bằng `/newbot`, đặt tên/username. Lưu token bằng trình quản lý mật khẩu; không dán vào tài liệu.
2. Sau khi được phép, tạo credential **Telegram API** trong n8n. Nhập token vào trường Access Token; giữ Base URL chính thức. Gán cùng credential cho **tất cả** node Telegram ở cả ba workflow, kể cả các node báo lỗi.
3. Lấy chat ID số dương của **chat riêng** với bot bằng bản cập nhật đã kiểm tra trên bot thử nghiệm (hoặc cách Telegram cho phép). Với JSON hiện tại allowlist trống, có thể xem đầu ra Telegram Trigger sau khi được phép Test Trigger nhưng không sửa gate để tải tự động. Không dùng bot công cộng không tin cậy để thu token hay nội dung.
4. Thêm chat ID dạng chuỗi vào `allowedChatIds`, ví dụ minh họa `["123456789"]`, trong ba node config. Không dùng username hay ID nhóm. Có thể điền Restrict to Chat IDs ở Trigger để tăng phòng vệ nhưng Code gate vẫn là nguồn kiểm tra chính.
5. Trigger chỉ subscribe `message`, **Download Images/Files tắt**. Download ở trigger xảy ra trước Code gate nên tuyệt đối không bật. Chỉ có một Trigger cho bot. Test webhook và production webhook có thể ghi đè nhau; không Test Trigger khi bot đang vận hành nếu chưa cho phép gián đoạn.
6. Không Publish/Activate ở lần bàn giao local. Workflow 03 chỉ dùng Execute Sub-workflow, không đăng ký webhook riêng.

## 5. Google Sheets: tab, tiêu đề và khóa

Tạo spreadsheet riêng, tối thiểu sáu tab đúng chính tả: `Lessons`, `Cards`, `Questions`, `Schedule`, `Reviews`, `Deliveries`. Import/copy dòng đầu `Bang-du-lieu-mau.csv` vào **hàng 1 của từng tab**; cùng 23 cột A:W, không đổi tên, không thêm dòng tiêu đề phụ, không gộp ô. Các cột không dùng trong tab được để rỗng. Nên định dạng cột ID/chat/message là Plain text; không nhập công thức từ nội dung AI. Node ghi dùng **RAW**, ngăn chuỗi bắt đầu `=` thành công thức. Giới hạn nội bộ 45.000 ký tự/ô; nguồn tối đa 24.000 ký tự.

| Cột | Ý nghĩa |
|---|---|
| `row_key` | Khóa upsert duy nhất trong từng tab; không dùng row_number làm ID |
| `lesson_id` | Khóa liên kết về Lessons; trống cho báo cáo tuần |
| `chat_id` | Chuỗi ID riêng được cho phép; không dùng tên/số điện thoại |
| `status` | Lessons: processing/complete; Cards/Questions: draft; Schedule: planned; Reviews: self_reported; Deliveries: sent |
| `created_at` | ISO UTC khi nhận bài/ghi lượt; không phải ngày nội dung gốc |
| `kind` | lesson/card/mcq/schedule/review/reminder/weekly |
| `title` | Tên bài do AI tạo; cần người đối chiếu |
| `content_json` | Lessons: summary/warnings/prompt_version; Cards/Questions: object có trích đoạn nguồn |
| `source_text` | Nguồn transcript/OCR tự động; chỉ có ở Lessons; chưa phải bản gốc được kiểm chứng |
| `source_kind` | audio/image/pdf; không có URL file hay token |
| `needs_review` | Chuỗi true với học liệu; luôn yêu cầu kiểm chứng con người |
| `card_count` | Số flashcard hợp lệ của bài, giới hạn 3–30 |
| `message_id` | Telegram message ID nhận bài hoặc lệnh ôn |
| `offset_days` | 1/3/7/14 với Schedule |
| `due_at` | ISO UTC giờ đến hạn tương đương 20:00 Việt Nam |
| `event_id` | ID Calendar định danh trước khi tạo, chữ base32hex hợp lệ |
| `sent_at` | ISO UTC sau biên nhận gửi Telegram |
| `reviewed_count`, `wrong_count` | Số lượt-thẻ tự khai, không phải kết quả chấm tự động |
| `reviewed_at` | Thời điểm hệ thống nhận lệnh ôn, không cho backdate |
| `period_start`, `period_end` | Cửa sổ báo cáo tuần, đầu bao gồm/cuối không bao gồm |
| `telegram_message_id` | Biên nhận tin gửi để đối soát |

Khóa: Lessons `l123m10`; Cards `l123m10c1..cN`; Questions `l123m10q1..qN`; Schedule `l123m10d1/d3/d7/d14`; Calendar `a123b10d1` tương ứng; Reviews `r123m11`; Deliveries `notify_l123m10d1` hoặc `weekly_123_YYYY-MM-DD`. Tất cả ví dụ chỉ minh họa. Không sửa khóa để ép chạy lại. Không chia sẻ Sheet công khai; ai đọc Sheet có thể đọc toàn bộ nội dung các chat trong đó. Quyền chatbot không thay thế quyền chia sẻ Google.

### OAuth Sheets và Calendar

1. Sau phê duyệt, tạo credential **Google Sheets OAuth2 API** và **Google Calendar OAuth2 API** bằng hướng dẫn Cloud của n8n; dùng Sign in with Google nếu gói/instance hỗ trợ managed OAuth.
2. Nếu cần OAuth client riêng: tạo Google Cloud project riêng, bật Sheets API và Calendar API; theo tài liệu n8n, bật thêm **Google Drive API cho tích hợp Sheets/metadata** (không thêm workflow lưu file Drive), cấu hình consent screen/test users, tạo OAuth client Web, **copy chính xác OAuth Redirect URL mà n8n hiển thị** vào Google. Không đoán redirect URL và không lưu client secret ở file dự án. Tham khảo tài liệu n8n bên dưới.
3. Cho credential quyền đọc/ghi Sheet chỉ định và tạo sự kiện Calendar riêng theo scope provider hiển thị; không cấp quyền Drive rộng không cần thiết. Xác minh tài khoản có quyền Editor Sheet và quyền sửa Calendar.
4. Gán credential Sheets cho mọi Read/Save/Begin/Complete node; Calendar cho bốn node Calendar. OAuth test và dropdown có thể gọi Google ngay cả khi workflow chưa kích hoạt.
5. Copy spreadsheet ID từ URL tài khoản của chính người dùng, điền `spreadsheetId`. Calendar Settings → Integrate calendar → Calendar ID, điền `calendarId` chính xác (không dùng placeholder). SheetName dùng mode name, Document dùng ID. Nếu mapping báo schema thay đổi, refresh danh sách cột và giữ `row_key`, các cột trong CSV, RAW.

## 6. Cấu hình API không nhúng bí mật

- **Whisper transcription**: HTTP Request POST endpoint chính thức `/v1/audio/transcriptions`, Predefined Credential Type → **OpenAI** (`openAiApi`). Gán credential OpenAI; không tự viết Authorization trong node. Body multipart: `file` lấy binary `data`, `model` từ config, `response_format=json`. Không đặt Content-Type thủ công vì multipart cần boundary. Giữ `whisperModel=whisper-1` hoặc model được tài khoản hiện tại hỗ trợ; thay model phải kiểm tra lại định dạng file/response và hợp đồng.
- **Claude extract source**, **Claude generate study**: HTTP Request POST `https://api.anthropic.com/v1/messages`, Predefined Credential Type → **Anthropic** (`anthropicApi`); credential này thuộc các node AI tích hợp của n8n. Header không bí mật `anthropic-version:2023-06-01`. Gán cùng credential Anthropic, base URL chính thức. Model ID mặc định là `REPLACE_CLAUDE_MODEL_ID`; chọn model hỗ trợ ảnh/PDF và ngân sách từ danh mục hiện hành của tài khoản, không coi tên model mẫu là đảm bảo còn dùng được.
- Không có API key trong body/config. HTTP Request không theo redirect; TLS giữ kiểm tra; timeout 120.000 ms, không bật Never Error và không retry tự động. Timeout không chứng minh provider chưa xử lý/không tính tiền.
- Nếu instance không có predefined Anthropic: không chọn tên credential bịa. Tạo lại HTTP node theo tài liệu instance bằng **Generic Credential Type → Header Auth** với header `x-api-key` nằm trong credential, không trong JSON; giữ header anthropic-version ở node. Người dùng tự nhập bí mật; kiểm thử lại sau phê duyệt.
- Âm thanh: một lần Whisper + một lần Claude. Ảnh/PDF: một lần Claude trích nguồn + một lần Claude tạo học liệu. Không có agent tools, web search, tự truy cập link trong bài hoặc dịch vụ OCR bổ sung.
- Xem `Hop-dong-tich-hop-AI.md` trước khi thay prompt; Người 2 phê duyệt nội dung. Không chỉ thay prompt khiến mất quote/needs_review rồi bỏ validator để cho chạy.

## 7. Import và nối sub-workflow

1. Chỉ import các file, không Publish/Activate. Trong n8n menu Import from File, import theo thứ tự **03 → 02 → 01**. Lưu từng workflow; ghi lại ID do **instance hiện tại** cấp.
2. Node 03 `Review input` đặt Accept all data (`passthrough`). Settings cho phép được gọi bởi workflow 01 trong cùng project; không cho workflow người lạ. 03 không cần activation để được Execute Workflow gọi.
3. Trong 01 `Gate and config`, điền `reviewWorkflowId` bằng ID 03 vừa import. Node `Call review workflow` source database, mode once, waitForSubWorkflow true; không trỏ ID file/tên workflow hoặc ID giả từ môi trường khác. Trigger passthrough nên không cần workflowInputs mapping.
4. Ba config entry cần đồng bộ: 01 `Gate and config`, 02 `Reminder config`, 03 `Review gate`. Điền allowlist và spreadsheetId đúng cả ba; calendarId/model/reviewWorkflowId cần cho 01. Giữ `liveEnabled:false` đến khi người dùng duyệt thực thi dịch vụ. Có thể chỉnh `defaultConfig` rồi chạy generator **trước** cấu hình riêng trên n8n; generator ghi đè toàn bộ JSON local và CSV, không cập nhật workflow đã import.
5. Gán credential cho mọi node như trên. Mở từng node, kiểm tra không đỏ/unknown node, schema và expressions; không Execute chỉ để kiểm tra hình thức. Không thêm token trong URL download.
6. Settings timezone của cả ba là Asia/Ho_Chi_Minh, thời lượng execution tối đa 900 giây; nếu gói Cloud giới hạn thấp hơn thì dùng giới hạn gói và tách file nhỏ. Không có execution chờ 14 ngày.
7. Sau phê duyệt riêng cho chạy thật, đổi liveEnabled thành true trong đúng workflow cần test; test sub-workflow trước và 01 bằng bot thử nghiệm. **Bàn giao này không làm bước đó.** Giữ 02 inactive trong khi kiểm thử 01 để tránh nhắc tự chạy.

## 8. Giới hạn đầu vào và chất lượng

| Loại | Chính sách local trước gọi API |
|---|---|
| Âm thanh | MP3/MPEG, M4A/MP4 âm thanh, WAV, OGG voice, WEBM, FLAC; tối đa 19.000.000 bytes |
| Ảnh | JPEG/PNG/WEBP; tối đa 4.500.000 bytes |
| Slide/tài liệu | PDF ≤4.500.000 bytes; PPT/PPTX xuất PDF trước |
| Không có file/thiếu file_size/album | Từ chối/hướng dẫn; không gọi AI |
| Nhóm/kênh/chat ngoài allowlist | Bỏ im lặng; không tải/gọi API |

Các ngưỡng là chính sách bảo thủ của bản này, không đại diện toàn bộ giới hạn nhà cung cấp. Binary tải xong được kiểm tra chiều dài và magic bytes theo MIME trước khi gửi AI; **không phải trình quét virus hay parser đầy đủ**. PDF có thể dưới dung lượng nhưng quá nhiều trang, mã hóa hoặc không đọc được; provider có thể từ chối. Người dùng giới hạn thử nghiệm PDF ≤20 trang, ngắn/rõ, không mật khẩu; workflow chưa đếm trang/hạn chế dimensions ảnh bằng thư viện parser. Không có chia nhỏ tự động và không cắt nguồn im lặng: nguồn ngoài 40–24.000 ký tự bị từ chối. Response Claude bị cắt `max_tokens`, JSON lỗi, MCQ ngoài 5–10, câu trùng hoặc quote không tồn tại sẽ dừng.

OCR/Whisper có thể nghe/đọc sai, bỏ sót, hoặc tạo chữ không có trong file. Validator chỉ chứng minh trích đoạn tồn tại trong **văn bản tự động**, không chứng minh văn bản đó đúng với ảnh/âm thanh, hay đáp án đúng suy luận. Luôn giữ `needs_review=true`, lưu source_text/warnings, không bịa timestamp/số trang. Người 3 đối chiếu file gốc, từng câu hỏi/đáp án và cảnh báo trước dùng học/đánh giá. File quá ngắn không đủ 5 câu chất lượng nên yêu cầu bài rõ/rộng hơn thay vì ép AI bịa.

## 9. Lịch ôn và định nghĩa hoàn tất

Bốn ngày ôn là ngày lịch địa phương của lúc nhận bài +1/+3/+7/+14, lúc **20:00 Việt Nam**, mỗi event 30 phút. Không phải đúng 24/72/168/336 giờ kể từ nhận file. UTC ISO được dùng lưu trữ; ví dụ nhận `2026-11-27T18:30Z` tức 01:30 ngày 28/11 VN thì lịch +1 là 20:00 ngày 29/11 VN. Không gắn học liệu vào Calendar, chỉ ID bài/nội dung chung để giảm rò rỉ. Calendar events riêng tư, không attendees, tắt default Calendar reminders để Telegram làm kênh nhắc chính.

Nhắc theo Schedule không đọc trạng thái sửa/xóa sự kiện Calendar. Nếu sửa lịch thủ công, phải đồng bộ `due_at` trong Schedule có kiểm soát; xóa event không tự hủy nhắc. Schedule planned không đổi sang completed khi `/on`; Reviews là nhật ký độc lập. Nếu 02 tắt nhiều ngày, lần chạy kế tiếp gửi các lịch quá hạn chưa có ledger; có thể nhiều tin cho cùng bài. Lịch đã ôn sau due được bỏ nhắc. Báo cáo tuần chỉ bù vào thứ Hai khi chạy, không có catch-up tự động cho thứ Hai bị mất; cần chạy thủ công vào thứ Hai sau khi duyệt hoặc tổng hợp ngoài workflow và ghi rõ giới hạn.

## 10. Trùng, ghi dở và khôi phục an toàn

**Không hứa exactly-once.** Sheets không có unique constraint/transaction/lock. Hai execution đồng thời có thể cùng đọc chưa có bài rồi cùng upsert/gọi AI. Bản MVP dùng nhóm nhỏ và vận hành nối tiếp: gửi từng bài, chờ hoàn tất; không chạy lại/retry song song. Nếu gói n8n có điều khiển concurrency thì giới hạn phù hợp sau xác minh tài liệu gói, không bịa setting JSON. Nếu cần nhiều người/dung lượng lớn phải thiết kế kho có atomic claim riêng sau duyệt.

| Trạng thái/lỗi | Hành động Người 1 |
|---|---|
| complete + Telegram xác nhận thất bại | Học liệu/lịch có thể đã đủ. Không gọi lại AI; kiểm Sheet và bốn event rồi gửi xác nhận thủ công sau được phép |
| processing | Chặn tự replay cùng message ID; xem execution node lỗi, không xóa trạng thái để thử mù |
| AI 400/schema/quote | Chưa có học liệu hợp lệ; marker processing vẫn tồn tại. Lưu lý do, sửa prompt/file trong phạm vi duyệt; test lại nguồn mới sau đối soát |
| Sheets ghi Cards/Questions dở | Có thể đã có một phần row; node Verify kiểm số receipt trước đi tiếp. Đối soát row_key, khôi phục phần thiếu từ execution đã xác minh, không coi appendOrUpdate là transaction |
| Calendar lỗi hoặc timeout | Event có thể đã tạo. Tra ID dự định `a<chat>b<message>d<days>` và thời gian, không tạo ID mới để né 409 |
| Calendar 409 | Không coi tự động là thành công; GET/kiểm tra event hiện hữu, nếu đúng bài/lịch thì phục hồi Schedule tương ứng và tiếp tục phần còn thiếu có kiểm soát |
| Send notification thành công nhưng Save Deliveries lỗi | Telegram đã gửi, ledger chưa có nên lần sau có thể gửi lại. Đối chiếu biên nhận; ghi bù Deliveries chỉ khi có bằng chứng; không gắn sent giả |
| Một thông báo Telegram lỗi/timeout ở lần lặp sau | Workflow 02 dừng trước thông báo kế tiếp. Các thông báo trước đã ghi và kiểm ledger nên không mất ghi nhận chỉ vì item sau lỗi; lần chạy sau ledger lọc chúng. Vẫn có cửa sổ không tránh được ở **một tin hiện tại**: gửi thành công nhưng timeout/kiểm receipt/lưu ledger lỗi nên chưa chắc đã có ledger. Đối chiếu tin hiện tại trước chạy lại, không tự retry |
| `/on` ghi thành công nhưng xác nhận lỗi | Reviews đã có row_key; cùng tin không ghi thêm. Tin mới là lượt mới nên tránh gửi lệnh mới chỉ để thử lại |

Quy trình phục hồi: (1) giữ workflow liên quan inactive, lưu snapshot hiện trạng có bảo vệ; (2) ghi lesson_id/execution ID, xác định tác dụng phụ đã chắc chắn và chưa rõ; (3) kiểm Lessons/Cards/Questions/Schedule/Reviews/Deliveries và Calendar theo khóa; (4) xin duyệt thao tác ghi bù/sửa/xóa cụ thể; (5) phục hồi node/row thiếu từ dữ liệu đã validate, không chạy lại cả luồng AI nếu đã có kết quả; (6) chỉ đổi complete khi đủ dữ liệu và bốn lịch, không cần xóa nội dung để giả kết quả mới. Chưa có chức năng tự rollback hoặc tự resume phần dở. Không tự xóa Sheet/event đã tạo.

Node lỗi của 01/03 đi Failure notice → Send failure → Stop failed execution, không gửi thông báo hoàn tất giả. Thông báo chung tránh đưa nội dung/provider error/token ra Telegram; xem execution để biết node và lỗi chi tiết. Nếu chính Telegram/OAuth/mạng lỗi, tin báo lỗi cũng có thể thất bại. 02 dừng tại node lỗi, xem Executions; không broadcast lỗi của người này sang chat khác và không có error-workflow thứ tư tự đăng ký.

## 11. Bảo mật, lưu trữ và chi phí

- Dùng file có quyền chia sẻ/ghi âm, ẩn danh trước tải bot. Dữ liệu qua Telegram → n8n → OpenAI/Anthropic → Sheets; Google giữ lịch/nhật ký, Telegram giữ phản hồi. Không hứa dữ liệu chỉ ở máy local khi người dùng chạy tích hợp.
- Chỉ tin metadata webhook được n8n Telegram Trigger xác thực; allowlist là kiểm tra bổ sung, không tạo public Webhook tùy ý để bypass. Hạn chế quyền gọi sub-workflow 03, vì passthrough không chứng minh nguồn thực sự từ Telegram nếu workflow khác được phép giả dữ liệu.
- JSON không có credential/pinData. Không pin bài thật để chia sẻ workflow. Thành công không lưu execution theo config; lỗi lưu execution để phục hồi, nên có thể chứa binary/base64/source/payload nhạy cảm. Người 1 đặt retention ngắn nhất đáp ứng phục hồi (ví dụ 7 ngày nếu gói hỗ trợ), hạn chế quyền project và xóa sau đối soát có phê duyệt; chính sách tài khoản/gói có thể chi phối thiết lập. Không hứa saveDataSuccessExecution=none xóa dữ liệu nhà cung cấp.
- Sheets lưu source_text và nội dung lâu dài cho đến người dùng quản lý; không tự thêm job xóa chưa duyệt. Không lưu file gốc vào Drive. Bản gốc còn ở Telegram và tùy retention n8n/provider.
- Dung lượng/nguồn/output token có giới hạn nhưng không có hard monetary budget/rate limit per-chat. Người dùng đặt ngân sách/quota/alerts tại API provider và n8n; theo dõi usage. Không có giá/chi phí thực nghiệm do chưa gọi thật. Nhắc/tuần không dùng AI nên không có token AI nhưng vẫn tốn execution/API quota.

## 12. Kiểm thử và bằng chứng nghiệm thu

### Đã làm offline, không gọi dịch vụ

```powershell
node workflow-kit.mjs
node tests/check-artifacts.mjs
node --test tests/validate-workflows.mjs
node tests/validate-workflows.mjs
node --check tests/validate-workflows.mjs
graphify update .
```

Generator chỉ ghi JSON/CSV local. Test có fixture tổng hợp đánh dấu rõ, không mock thành công bên ngoài rồi gọi là tích hợp. Test kiểm cấu trúc node/connection, ID, credential không nhúng, compile JS/expression, allowlist/nhóm, file spoof/size, JSON/nguồn/MCQ, lịch +1/+3/+7/+14, chủ bài, ôn trùng, ledger và báo cáo tuần tự khai. Lint local kiểm newline/trailing whitespace/no comments và kiểu trường workflow tối thiểu. Không có TypeScript/compiler hoặc ESLint project đã cài, không tự cài dependency; field-contract check **không thay thế kiểm tra type n8n runtime**. Kết quả cuối sau review: 36/36 test offline đạt; checker/syntax đạt; đã vá MIME voice MP3/M4A, kiểm card_count lưu trữ và vòng lặp ghi ledger từng tin. Graph AST cập nhật 148 nodes/216 edges; kết quả không thay thế kiểm thử Cloud thật.

### Chờ kiểm thử trên instance/tài khoản sau phê duyệt

- [ ] Ghi phiên bản n8n Cloud thật, ngày thử, người thử, workflow ID nội bộ; import không unknown node; gán đúng credential, refresh mapping.
- [ ] Kiểm allowlist/private: file ngoài danh sách và trong nhóm không tải, không gọi AI/Google; kiểm cả allowlist bị bỏ trống.
- [ ] File không hỗ trợ/oversize/thiếu size được hướng dẫn; file MIME giả dừng trước AI.
- [ ] Bài âm thanh ngắn ẩn danh → transcript → 3–30 thẻ, 5–10 MCQ, summary có nguồn; Người 3 đối chiếu.
- [ ] Bài ảnh rõ và PDF ≤20 trang → source có warnings; ảnh mờ/nguồn thiếu không được coi đúng vì schema đạt.
- [ ] Sheets đủ row_key; bốn Calendar event lúc 20:00 đúng ngày/zone; chỉ sau đủ bước có complete/xác nhận.
- [ ] Cùng update/message ID không gọi AI lại; gửi file mới sinh bài mới; mô phỏng processing thì dừng.
- [ ] `/on` đúng/sai cú pháp, sai chủ bài, count vượt card_count, replay cùng message ID; Reviews và phản hồi đúng.
- [ ] Test 02 có due quá khứ/future và ledger; không có Reviews phải nói chưa có dữ liệu. Test thứ Hai trong môi trường riêng có phê duyệt, không sửa đồng hồ production.
- [ ] Thu hồi OAuth/quota/provider 400/timeout ở môi trường thử: không có success giả; kiểm ghi dở/phục hồi bằng ID, không tạo trùng Calendar.
- [ ] Tắt workflow sau thử, xuất lại bản không credential/pinData; ghi kết quả thật và lỗi còn mở, không dùng test offline làm bằng chứng live.

### Sáu ảnh thật cần bàn giao — hiện chưa có

1. Toàn cảnh 01 và đường nối 02/03; thấy trạng thái inactive ở bản bàn giao.
2. Telegram Trigger: message, download=false, credential chỉ hiện tên đã ẩn thông tin nhạy cảm; gate private/allowlist đã che ID.
3. Phân loại MIME/dung lượng và File Get sau gate, một execution file hợp lệ/không hợp lệ đã ẩn danh.
4. Node Whisper/Claude: method, auth credential, mapping và model; **khóa phải ẩn**, không lộ request payload bài thật.
5. Node Sheets/mapping và các tab/row_key của bài thử ẩn danh; không lộ Sheet URL/ID nhạy cảm hoặc nội dung cá nhân.
6. Bốn Calendar event đúng ngày giờ, cùng execution thành công/complete có mã thử; chỉ chụp sau chạy thật được duyệt.

Không tạo ảnh minh họa thay thế rồi gọi là ảnh cấu hình thật. Nếu chưa có tài khoản, để mục này “chờ cấu hình và phê duyệt chạy tích hợp”. Chỉ hỗ trợ chụp qua phiên trình duyệt đã được cho phép.

## 13. Lịch bàn giao ba ngày

| Ngày | Người 1 | Phối hợp / tiêu chí |
|---|---|---|
| 1 | Chuẩn bị JSON local, schema/CSV, import inactive và checklist credential | Người 2 duyệt prompt/schema; chưa có secret trong hiện vật |
| 2 | Sau phê duyệt: cấu hình bot/Google/API, test bài ẩn danh và lỗi, đối soát partial | Người 3 đối chiếu nguồn, câu hỏi/đáp án; ghi số liệu thực không suy đoán |
| 3 | Sửa lỗi trong phạm vi, test nhắc/ôn/báo cáo, chụp sáu ảnh thật, xuất File 5 PDF | Bàn giao JSON inactive không credential, bảng test thật, hạn chế còn mở |

Đây là lịch thực hiện đề xuất đã cụ thể hóa từ kế hoạch, không ghi các ngày chưa làm là đã hoàn thành.

## 14. Xuất PDF và bàn giao

Mở File 5 trong trình đọc Markdown có hỗ trợ Mermaid (hoặc chuyển sơ đồ sang ảnh do chính công cụ render, không ảnh cấu hình giả). Dùng Print → Save as PDF, A4, kiểm font tiếng Việt, bảng không tràn, code không bị cắt và liên kết còn đọc được. Đặt tên File-5-Quy-trinh-va-huong-dan-cau-hinh.pdf sau khi kiểm tra bản in. Hiện chưa sinh PDF và không cài công cụ export. Nộp cùng ba JSON, schema, CSV header và kết quả thử thật khi có; không gộp token/secret/execution raw. Không thay thế sáu ảnh bằng ảnh test unit.

## 17. Danh mục lệnh điều khiển Telegram Bot & Mini App

Hệ thống hoạt động hoàn toàn trên **Telegram Mini App** (không gửi link text):
- `/app` hoặc `/start`: Mở ngay giao diện Mini App ôn tập flashcard & trắc nghiệm.
- `/thongke` hoặc `/status`: Xem tổng số bài học, flashcard và câu hỏi trắc nghiệm đã tạo.
- `/xoa`, `/clear`, `/reset`: Xóa sạch toàn bộ bài học và làm mới Mini App.
- `/help` hoặc `/huongdan`: Xem hướng dẫn sử dụng và danh sách các lệnh.


Để chạy giao diện Web ôn tập và trắc nghiệm:
```powershell
cd D:\_Project\ProjectNhom\frontend
npm install
npm run dev
```
Trình duyệt sẽ mở tại `http://localhost:3000`.
- **Giao diện Flashcard:** Lật thẻ 3D, hiển thị trích dẫn nguồn (quote), đánh dấu "Đã Nhớ" hoặc "Chưa Nhớ".
- **Giao diện MCQ:** 4 lựa chọn, chấm điểm tức thì kèm giải thích chi tiết.
- **Tải lên bài giảng:** Có thể nhập n8n Webhook URL để gọi trực tiếp workflow `01-web-gemini-ingest.json`, hoặc để trống để thử nghiệm ở chế độ Demo Mock.


Đã đọc tài liệu/source công khai chính thức ngày 27/11/2026, nhánh `master` có thể thay đổi; không tải/cài toàn bộ n8n. Chưa pin phiên bản instance Cloud, nên phải kiểm import/runtime trước nghiệm thu tích hợp.

- n8n HTTP Request, multipart và auth: https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/
- Telegram Trigger source (download, updates, một webhook): https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Telegram/TelegramTrigger.node.ts
- Telegram file get/send và binary `data`: https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Telegram/Telegram.node.ts
- HTTP Request schema (credential selectors, multipart, response/timeout/redirect): https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/HttpRequest/V3/Description.ts
- Sheets upsert/matchingColumns/schema: https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Google/Sheet/v2/actions/sheet/appendOrUpdate.operation.ts
- Sheets read/returnFirstMatch: https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Google/Sheet/v2/actions/sheet/read.operation.ts
- Sheets RAW và header location: https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Google/Sheet/v2/actions/sheet/commonDescription.ts
- Calendar event ID/start/end/reminders: https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Google/Calendar/EventDescription.ts
- Execute Workflow và passthrough: https://github.com/n8n-io/n8n/tree/master/packages/nodes-base/nodes/ExecuteWorkflow
- Code node JS mode: https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Code/Code.node.ts
- Schedule cron: https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Schedule/ScheduleTrigger.node.ts
- Loop v3 output done/loop và continuation input: https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/SplitInBatches/v3/SplitInBatchesV3.node.ts
- Loop Over Items và ví dụ nối output 1 về input 0: https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.splitinbatches/
- itemMatching trong Code node: https://docs.n8n.io/code/cookbook/builtin/itemmatching/
- Google OAuth cấu hình: https://docs.n8n.io/integrations/builtin/credentials/google/oauth-generic/
- Whisper transcription API: https://platform.openai.com/docs/api-reference/audio/createTranscription
- Claude Messages text/image/PDF schema: https://platform.claude.com/docs/en/api/messages/create
- OpenAI credential auth: https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/credentials/OpenAiApi.credentials.ts
- Anthropic credential auth: https://github.com/n8n-io/n8n/blob/master/packages/%40n8n/nodes-langchain/credentials/AnthropicApi.credentials.ts
