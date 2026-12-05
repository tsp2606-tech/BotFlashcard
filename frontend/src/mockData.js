export const TELEGRAM_BOT_HANDLE = '@flashcardceaterbot';
export const TELEGRAM_BOT_URL = 'https://t.me/flashcardceaterbot';

export const WELCOME_STEPS = [
  {
    step: 1,
    title: 'Gửi tài liệu vào Bot',
    description: 'Hỗ trợ slide PDF, ảnh chụp bài tập (JPG/PNG) và file ghi âm bài giảng.',
    icon: 'upload'
  },
  {
    step: 2,
    title: 'Gemini AI phân tích tự động',
    description: 'Tóm tắt ý chính kèm trích đoạn nguồn và sinh bộ thẻ Flashcard thông minh.',
    icon: 'ai'
  },
  {
    step: 3,
    title: 'Ôn tập thông minh mỗi ngày',
    description: 'Lật thẻ, vuốt trái/phải ghi nhớ sâu và nhận nhắc ôn tự động theo lịch SRS.',
    icon: 'cards'
  }
];

export const WELCOME_FEATURES = [
  {
    id: 'modes',
    title: '2 Chế độ học',
    subtitle: 'Chọn A/B/C/D & Vuốt thẻ',
    tone: 'indigo'
  },
  {
    id: 'srs',
    title: 'Lịch ôn SRS',
    subtitle: 'Ưu tiên thẻ hay quên',
    tone: 'violet'
  },
  {
    id: 'share',
    title: 'Chia sẻ lớp học',
    subtitle: 'Gửi bạn bè cùng ôn tập',
    tone: 'blue'
  },
  {
    id: 'mascot',
    title: '6 Linh vật động',
    subtitle: 'Giữ chuỗi ngày học tập',
    tone: 'amber'
  }
];

export const REPORT_PERIODS = [
  { id: '7d', label: '7 ngày qua', days: 7 },
  { id: '30d', label: '30 ngày', days: 30 },
  { id: 'all', label: 'Tất cả', days: null }
];
