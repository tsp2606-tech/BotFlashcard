import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Layers,
  Sparkles,
  Trash2,
  Sun,
  Moon,
  ArrowRight,
  AlertTriangle,
  X
} from 'lucide-react';
import FlashcardSection from './components/FlashcardSection.jsx';
import UploadSection from './components/UploadSection.jsx';
import { MOCK_LESSON } from './mockData.js';

const THEME_META = {
  light: {
    label: 'Sáng',
    nextLabel: 'Chuyển sang giao diện Tối dịu mắt',
    headerColor: '#ffffff',
    bgColor: '#f8fafc',
    Icon: Sun
  },
  dark: {
    label: 'Tối',
    nextLabel: 'Chuyển sang giao diện Sáng',
    headerColor: '#0f172a',
    bgColor: '#0f172a',
    Icon: Moon
  }
};

function getInitialTheme() {
  try {
    const saved = localStorage.getItem('study_theme');
    if (saved === 'light' || saved === 'dark') return saved;
    if (saved === 'black') return 'dark';
  } catch {
    // ignore storage errors
  }
  if (window.Telegram?.WebApp?.colorScheme === 'dark') {
    return 'dark';
  }
  if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export default function App() {
  const [activeTab, setActiveTab] = useState('flashcards'); // 'flashcards' | 'summary' | 'upload'
  const [lesson, setLesson] = useState(MOCK_LESSON);
  const [reviewStats, setReviewStats] = useState(null);
  const [userId, setUserId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [theme, setTheme] = useState(getInitialTheme);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [toast, setToast] = useState(null);

  // Áp dụng theme vào <html> và đồng bộ màu thanh Telegram WebApp
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('study_theme', theme);
    } catch {
      // ignore
    }

    const meta = THEME_META[theme] || THEME_META.light;
    const tg = window.Telegram?.WebApp;
    if (tg) {
      try {
        tg.setHeaderColor?.(meta.headerColor);
        tg.setBackgroundColor?.(meta.bgColor);
      } catch {
        // Older Telegram clients may not support hex colors
      }
    }
  }, [theme]);

  // Tự ẩn toast sau 3 giây
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  // Nhận userId từ URL query parameter (?user=123456) hoặc từ Telegram WebApp context
  useEffect(() => {
    if (window.Telegram?.WebApp) {
      const tg = window.Telegram.WebApp;
      tg.ready();
      tg.expand();

      const tgUserId = tg.initDataUnsafe?.user?.id;
      if (tgUserId) {
        setUserId(String(tgUserId));
        fetchUserData(String(tgUserId));
        return;
      }
    }

    const params = new URLSearchParams(window.location.search);
    const u = params.get('user');
    if (u) {
      localStorage.setItem('study_user_id', u);
      setUserId(u);
      fetchUserData(u);
    } else {
      const savedUser = localStorage.getItem('study_user_id');
      if (savedUser) {
        setUserId(savedUser);
        fetchUserData(savedUser);
      } else {
        fetchUserData('latest');
      }
    }
  }, []);

  const fetchUserData = async (uId) => {
    setLoading(true);
    try {
      const endpoint = uId === 'latest'
        ? '/api/study/latest'
        : `/api/study/${uId}`;

      const res = await fetch(endpoint);
      if (res.ok) {
        const data = await res.json();
        if (data.userId) {
          setUserId(data.userId);
          localStorage.setItem('study_user_id', data.userId);
        }
        if (data.flashcards?.length > 0 || data.mcqs?.length > 0) {
          const displayTitle = data.lessons?.length > 1
            ? `Kho Học Liệu (${data.lessons.length} bài) - Mới nhất: ${data.lessons[data.lessons.length - 1].title}`
            : (data.lessons?.[0]?.title || 'Bộ Học Liệu Cá Nhân');

          setLesson({
            lesson_id: `user_${data.userId || uId}`,
            title: displayTitle,
            source_kind: 'telegram',
            summary: data.lessons?.flatMap((l) => l.summary || []) || [],
            flashcards: data.flashcards || [],
            mcqs: data.mcqs || []
          });
        }
      }
    } catch (err) {
      console.warn('Không thể kết nối StudyBackend, dùng dữ liệu demo:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const handleUploadSuccess = (data) => {
    if (data && data.flashcards) {
      setLesson(data);
    } else {
      setLesson(MOCK_LESSON);
    }
    setActiveTab('flashcards');
  };

  const confirmDeleteAll = async () => {
    setShowDeleteConfirm(false);
    if (!userId) {
      setToast({
        type: 'info',
        text: 'Chế độ Demo không có dữ liệu máy chủ để xóa.'
      });
      return;
    }
    try {
      const res = await fetch(`/api/study/${userId}`, { method: 'DELETE' });
      if (res.ok) {
        setLesson(MOCK_LESSON);
        setReviewStats(null);
        setToast({ type: 'success', text: 'Đã xóa toàn bộ học liệu của bạn.' });
      } else {
        setToast({ type: 'error', text: 'Không thể xóa dữ liệu lúc này.' });
      }
    } catch (e) {
      setToast({ type: 'error', text: 'Lỗi kết nối khi xóa: ' + e.message });
    }
  };

  const flashcardCount = lesson.flashcards?.length || 0;
  const summaryCount = lesson.summary?.length || 0;
  const currentThemeMeta = THEME_META[theme] || THEME_META.light;
  const ThemeIcon = currentThemeMeta.Icon;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* Header */}
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/90 sticky top-0 z-20 transition-colors duration-200">
        <div className="max-w-4xl mx-auto px-3.5 sm:px-5 py-2.5 sm:py-3">
          <div className="flex items-center justify-between gap-2">
            {/* Brand */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-indigo-500/20">
                <Sparkles className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-[15px] sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-tight tracking-tight truncate">
                  StudyAI Portal
                </h1>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium leading-tight truncate mt-0.5">
                  Học Tập & Ôn Thi Gemini AI
                </p>
              </div>
            </div>

            {/* Right Controls: Desktop Tabs + Theme Switcher + Delete */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Desktop Navigation (2 Tabs) */}
              <nav className="hidden md:flex items-center gap-1 bg-slate-100 dark:bg-slate-800/90 p-1 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                <button
                  onClick={() => setActiveTab('flashcards')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    activeTab === 'flashcards'
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Flashcard</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] leading-none font-bold bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300">
                    {flashcardCount}
                  </span>
                </button>
                <button
                  onClick={() => setActiveTab('summary')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    activeTab === 'summary'
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Tóm Tắt</span>
                  {summaryCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] leading-none font-bold bg-slate-200/80 dark:bg-slate-600/70 text-slate-600 dark:text-slate-200">
                      {summaryCount}
                    </span>
                  )}
                </button>
              </nav>

              {/* Theme Switcher Button (Sáng / Tối) */}
              <button
                onClick={handleToggleTheme}
                title={currentThemeMeta.nextLabel}
                aria-label={currentThemeMeta.nextLabel}
                className="px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 cursor-pointer bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700/80"
              >
                <ThemeIcon className="w-3.5 h-3.5 text-amber-500 dark:text-indigo-400 shrink-0" />
                <span>{currentThemeMeta.label}</span>
              </button>

              {/* Delete Action */}
              {userId && (
                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  title="Xóa toàn bộ học liệu của bạn"
                  aria-label="Xóa hết"
                  className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 border border-rose-200/70 dark:border-rose-500/25 transition active:scale-95 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Xóa hết</span>
                </button>
              )}
            </div>
          </div>

          {/* Mobile Segmented Tab Bar (2 Spacious Tabs) */}
          <nav className="md:hidden mt-2.5 grid grid-cols-2 gap-1.5 bg-slate-100/90 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
            <button
              onClick={() => setActiveTab('flashcards')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                activeTab === 'flashcards'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs ring-1 ring-slate-200/70 dark:ring-slate-600/60'
                  : 'text-slate-600 dark:text-slate-400 active:bg-white/60 dark:active:bg-slate-700/50'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Flashcard</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none font-bold shrink-0 ${
                  activeTab === 'flashcards'
                    ? 'bg-indigo-50 dark:bg-indigo-500/25 text-indigo-600 dark:text-indigo-300'
                    : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {flashcardCount}
              </span>
            </button>
            <button
              onClick={() => setActiveTab('summary')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                activeTab === 'summary'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs ring-1 ring-slate-200/70 dark:ring-slate-600/60'
                  : 'text-slate-600 dark:text-slate-400 active:bg-white/60 dark:active:bg-slate-700/50'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Tóm tắt</span>
              {summaryCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none font-bold shrink-0 ${
                    activeTab === 'summary'
                      ? 'bg-indigo-50 dark:bg-indigo-500/25 text-indigo-600 dark:text-indigo-300'
                      : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {summaryCount}
                </span>
              )}
            </button>
          </nav>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-4xl mx-auto px-3.5 sm:px-5 py-4 sm:py-7 flex-1 w-full">
        {toast && (
          <div
            className={`mb-4 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 border ${
              toast.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                : toast.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                : 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300'
            }`}
          >
            <span>{toast.text}</span>
            <button onClick={() => setToast(null)} className="opacity-70 hover:opacity-100 p-0.5 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {loading && (
          <div className="p-3 mb-4 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 text-xs font-medium rounded-xl text-center">
            Đang tải dữ liệu học tập của bạn...
          </div>
        )}

        {/* Banner tiêu đề bài giảng */}
        <div className="relative overflow-hidden bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-900 dark:from-indigo-950 dark:via-slate-900 dark:to-slate-900 text-white rounded-2xl p-4 sm:p-6 mb-5 sm:mb-7 shadow-md shadow-indigo-950/10 dark:shadow-none border border-indigo-800/40 dark:border-slate-800">
          <div className="pointer-events-none absolute -top-14 -right-14 w-40 h-40 rounded-full bg-indigo-500/20 blur-2xl" />
          <div className="relative flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-indigo-200 bg-white/10 border border-white/10 px-2.5 py-0.5 rounded-full">
                  Chủ đề đang học
                </span>
                <span className="text-[11px] text-indigo-200/80 font-medium">
                  {flashcardCount} thẻ ôn tập{summaryCount > 0 ? ` • ${summaryCount} ý cốt lõi` : ''}
                </span>
              </div>
              <h2 className="text-[17px] sm:text-2xl font-bold sm:font-extrabold mt-2.5 text-white leading-snug tracking-tight break-words">
                {lesson.title}
              </h2>
            </div>

            {reviewStats && (
              <div className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-xl px-3.5 py-2 text-xs shrink-0 self-start sm:self-center">
                <span className="text-indigo-200/90 text-[11px]">Lượt ôn gần nhất</span>
                <p className="font-bold text-emerald-300 mt-0.5">
                  Đúng {reviewStats.known}/{reviewStats.total} ({Math.round((reviewStats.known / reviewStats.total) * 100)}%)
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Nội dung theo Tab */}
        {activeTab === 'upload' && (
          <UploadSection onUploadSuccess={handleUploadSuccess} />
        )}

        {activeTab === 'flashcards' && (
          <FlashcardSection
            cards={lesson.flashcards}
            mcqs={lesson.mcqs}
            onReviewFinish={(st) => setReviewStats(st)}
          />
        )}

        {activeTab === 'summary' && (
          <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 md:p-7 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 pb-1">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  Tóm Tắt Cốt Lõi Bài Giảng
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                  Đọc nhanh ý chính trước khi luyện Flashcard
                </p>
              </div>
            </div>

            {lesson.summary?.length > 0 ? (
              <div className="space-y-3">
                {lesson.summary.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 sm:p-4 bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 rounded-xl space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="w-5.5 h-5.5 rounded-md bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <p className="text-slate-800 dark:text-slate-100 font-medium text-[13.5px] sm:text-sm leading-relaxed">
                        {item.text}
                      </p>
                    </div>
                    {item.quote && (
                      <div className="ml-8 border-l-2 border-indigo-400 dark:border-indigo-500 pl-3 text-xs text-slate-500 dark:text-slate-400 italic leading-relaxed">
                        "{item.quote}"
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-6">
                Chưa có nội dung tóm tắt cho bài học này.
              </p>
            )}

            {flashcardCount > 0 && (
              <div className="pt-2">
                <button
                  onClick={() => setActiveTab('flashcards')}
                  className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white font-semibold text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <span>Bắt đầu ôn {flashcardCount} thẻ Flashcard</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800/90 bg-white/80 dark:bg-slate-900/70 py-3.5 px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] text-center text-[11px] sm:text-xs text-slate-400 dark:text-slate-500 transition-colors duration-200">
        Trợ Lý Học Tập Telegram Bot & Google Gemini AI
      </footer>

      {/* Modal xác nhận xóa học liệu */}
      {showDeleteConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Xóa toàn bộ học liệu?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Hành động này sẽ xóa các thẻ ôn tập hiện tại trên máy chủ và không thể hoàn tác.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="py-2.5 px-3 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                onClick={confirmDeleteAll}
                className="py-2.5 px-3 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
