import React from 'react';
import {
  Sparkles,
  Sun,
  Moon,
  ArrowRight,
  Send,
  FileUp,
  BrainCircuit,
  Layers,
  ListChecks,
  CalendarClock,
  Users,
  PawPrint
} from 'lucide-react';
import FlameMascot from './FlameMascot.jsx';
import {
  WELCOME_STEPS,
  WELCOME_FEATURES,
  TELEGRAM_BOT_HANDLE,
  TELEGRAM_BOT_URL
} from '../mockData.js';

function StepIcon({ type }) {
  if (type === 'upload') return <FileUp className="w-4.5 h-4.5" />;
  if (type === 'ai') return <BrainCircuit className="w-4.5 h-4.5" />;
  return <Layers className="w-4.5 h-4.5" />;
}

function FeatureIcon({ id }) {
  if (id === 'modes') return <ListChecks className="w-4.5 h-4.5" />;
  if (id === 'srs') return <CalendarClock className="w-4.5 h-4.5" />;
  if (id === 'share') return <Users className="w-4.5 h-4.5" />;
  return <PawPrint className="w-4.5 h-4.5" />;
}

function getFeatureIconBadgeCls(tone) {
  if (tone === 'violet') {
    return 'bg-stitch-secondary-fixed dark:bg-violet-500/20 text-[#5a00c6] dark:text-violet-300';
  }
  if (tone === 'blue') {
    return 'bg-stitch-container dark:bg-indigo-500/20 text-stitch-primary dark:text-indigo-300';
  }
  if (tone === 'amber') {
    return 'bg-stitch-tertiary-fixed dark:bg-amber-500/20 text-[#653e00] dark:text-amber-300';
  }
  return 'bg-stitch-primary-fixed dark:bg-indigo-500/20 text-[#3323cc] dark:text-indigo-300';
}

export default function WelcomeSection({
  theme = 'light',
  onToggleTheme,
  telegramUserName = '',
  streak = { current: 1 },
  mascotId = 'flame',
  hasExistingLessons = false,
  lessonCount = 0,
  cardCount = 0,
  onEnterApp,
  onOpenReport,
  onOpenStreakModal
}) {
  const isDark = theme === 'dark';
  const cleanUserName = typeof telegramUserName === 'string' ? telegramUserName.trim() : '';
  const greetingText = cleanUserName
    ? `Chào mừng ${cleanUserName} 👋`
    : 'Chào mừng bạn đến với StudyAI 👋';

  const handleOpenTelegramBot = () => {
    if (window.Telegram?.WebApp?.openTelegramLink) {
      window.Telegram.WebApp.openTelegramLink(TELEGRAM_BOT_URL);
    } else {
      window.open(TELEGRAM_BOT_URL, '_blank', 'noopener,noreferrer');
    }
  };

  const handleFeatureClick = (featureId) => {
    if (featureId === 'mascot') {
      onOpenStreakModal?.();
      return;
    }
    if (featureId === 'srs') {
      onOpenReport?.();
      return;
    }
    onEnterApp?.();
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-stitch-bg dark:bg-[#0f172a] text-stitch-ink dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* 1. Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-stitch-bg/95 dark:bg-[#0f172a]/95 backdrop-blur-md border-b border-slate-200/60 dark:border-slate-800/80 transition-colors duration-200">
        <div className="max-w-lg mx-auto px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-stitch-indigo to-stitch-violet text-white flex items-center justify-center shrink-0 shadow-sm shadow-indigo-500/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[17px] font-bold tracking-tight text-stitch-ink dark:text-slate-100 leading-tight truncate">
                StudyAI Portal
              </h1>
              <p className="text-[11px] font-medium text-stitch-muted dark:text-slate-400 leading-tight whitespace-nowrap truncate mt-0.5">
                Học Tập &amp; Ôn Thi AI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              title={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối dịu mắt'}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stitch-low dark:bg-[#1e293b] border border-slate-200/70 dark:border-slate-700/80 text-stitch-ink dark:text-slate-200 text-xs font-semibold hover:bg-stitch-container dark:hover:bg-slate-700 active:scale-95 transition-all whitespace-nowrap cursor-pointer min-h-[36px]"
            >
              {isDark ? (
                <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-stitch-muted shrink-0" />
              )}
              <span>{isDark ? 'Sáng' : 'Tối'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-lg mx-auto w-full px-4 pt-4 pb-6 space-y-5 flex-1">
        {/* 2. Hero Welcome Card */}
        <section className="rounded-2xl bg-stitch-card dark:bg-[#1e293b] hairline-card p-4 sm:p-5">
          {/* Top Row: Personalized Telegram Greeting & Cute Mascot Streak Badge */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <span
              title={greetingText}
              className="inline-flex items-center px-3 py-1 rounded-full bg-stitch-primary-fixed dark:bg-indigo-500/20 text-[#3323cc] dark:text-indigo-200 text-[12px] font-bold tracking-tight max-w-full truncate"
            >
              {greetingText}
            </span>
            <button
              type="button"
              onClick={onOpenStreakModal}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stitch-tertiary-fixed dark:bg-amber-500/20 text-stitch-on-tertiary-fixed dark:text-amber-300 border border-amber-300/60 dark:border-amber-500/30 text-[11px] font-bold tabular-nums whitespace-nowrap active:scale-95 transition cursor-pointer shrink-0"
            >
              <FlameMascot mascot={mascotId} streak={streak.current} className="w-4 h-4" />
              <span>Streak {Math.max(1, Number(streak.current) || 1)} ngày</span>
            </button>
          </div>

          {/* Headline & Description */}
          <h2 className="text-[24px] sm:text-[27px] font-extrabold text-stitch-ink dark:text-slate-50 leading-[1.28] tracking-tight mb-2.5">
            Học Nhanh Hơn, Nhớ Lâu Hơn Cùng AI
          </h2>
          <p className="text-[14px] text-stitch-muted dark:text-slate-300 leading-relaxed mb-5">
            {hasExistingLessons
              ? `Bạn đang có ${lessonCount} bài học (${cardCount} thẻ Flashcard) sẵn sàng ôn tập. Vào luyện ngay hoặc gửi thêm slide, ảnh bài tập vào Bot Telegram bất cứ lúc nào.`
              : 'Gửi slide PDF, ảnh chụp bảng hoặc ghi âm bài giảng vào Telegram Bot — hệ thống tự tạo Flashcard và Tóm tắt cốt lõi chỉ trong vài giây.'}
          </p>

          {/* Action Buttons */}
          <div className="space-y-2.5">
            {hasExistingLessons ? (
              <>
                <button
                  type="button"
                  onClick={onEnterApp}
                  className="w-full h-12 px-4 rounded-xl bg-stitch-indigo hover:bg-stitch-primary text-white text-[14px] font-semibold flex items-center justify-center gap-2 whitespace-nowrap active:scale-[0.98] transition-all shadow-sm shadow-indigo-500/20 cursor-pointer"
                >
                  <span className="whitespace-nowrap">Vào ôn tập ngay</span>
                  <ArrowRight className="w-4.5 h-4.5 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={handleOpenTelegramBot}
                  className="w-full h-12 px-4 rounded-xl bg-stitch-low dark:bg-slate-800/90 hover:bg-stitch-container dark:hover:bg-slate-700/80 text-stitch-primary dark:text-indigo-300 border border-slate-200/80 dark:border-slate-700 text-[14px] font-semibold flex items-center justify-center gap-2 whitespace-nowrap active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">Mở Bot Telegram gửi thêm bài</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleOpenTelegramBot}
                  className="w-full h-12 px-4 rounded-xl bg-stitch-indigo hover:bg-stitch-primary text-white text-[14px] font-semibold flex items-center justify-center gap-2 whitespace-nowrap active:scale-[0.98] transition-all shadow-sm shadow-indigo-500/20 cursor-pointer"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">Mở Bot Telegram gửi tài liệu</span>
                </button>

                <button
                  type="button"
                  onClick={onEnterApp}
                  className="w-full h-12 px-4 rounded-xl bg-stitch-low dark:bg-slate-800/90 hover:bg-stitch-container dark:hover:bg-slate-700/80 text-stitch-primary dark:text-indigo-300 border border-slate-200/80 dark:border-slate-700 text-[14px] font-semibold flex items-center justify-center gap-2 whitespace-nowrap active:scale-[0.98] transition-all cursor-pointer"
                >
                  <span className="whitespace-nowrap">Vào không gian học tập</span>
                  <ArrowRight className="w-4.5 h-4.5 shrink-0" />
                </button>
              </>
            )}
          </div>

          <p className="mt-3 text-center text-[12px] text-stitch-muted dark:text-slate-400">
            {TELEGRAM_BOT_HANDLE} • Miễn phí, không cần đăng ký
          </p>
        </section>

        {/* 3. Three-Step How-It-Works Section */}
        <section className="space-y-3">
          <h3 className="text-[16px] font-bold text-stitch-ink dark:text-slate-100 px-0.5">
            Quy trình 3 bước đơn giản
          </h3>
          <div className="space-y-2.5">
            {WELCOME_STEPS.map((item) => (
              <div
                key={item.step}
                className="flex items-start gap-3 p-4 rounded-2xl bg-stitch-card dark:bg-[#1e293b] hairline-card"
              >
                <div className="w-8 h-8 rounded-full bg-stitch-primary-fixed dark:bg-indigo-500/25 text-stitch-on-primary-fixed dark:text-indigo-200 text-sm font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {item.step}
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-[14px] font-bold text-stitch-ink dark:text-slate-100 mb-0.5">
                    {item.title}
                  </h4>
                  <p className="text-[12.5px] text-stitch-muted dark:text-slate-400 leading-relaxed">
                    {item.description}
                  </p>
                </div>
                <div className="w-9 h-9 rounded-xl bg-stitch-low dark:bg-slate-800 text-stitch-primary dark:text-indigo-300 flex items-center justify-center shrink-0">
                  <StepIcon type={item.icon} />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Feature Highlights Grid (2x2 Grid) */}
        <section className="grid grid-cols-2 gap-3">
          {WELCOME_FEATURES.map((feat) => (
            <button
              key={feat.id}
              type="button"
              onClick={() => handleFeatureClick(feat.id)}
              className="p-4 rounded-2xl bg-stitch-card dark:bg-[#1e293b] hairline-card text-left flex flex-col justify-between hover:border-indigo-300 dark:hover:border-indigo-500/50 active:scale-[0.98] transition cursor-pointer"
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2.5 ${getFeatureIconBadgeCls(
                  feat.tone
                )}`}
              >
                <FeatureIcon id={feat.id} />
              </div>
              <div>
                <h4 className="text-[14px] font-bold text-stitch-ink dark:text-slate-100 mb-0.5">
                  {feat.title}
                </h4>
                <p className="text-[12px] text-stitch-muted dark:text-slate-400 leading-snug">
                  {feat.subtitle}
                </p>
              </div>
            </button>
          ))}
        </section>
      </main>

      {/* 5. Subtle Footer */}
      <footer className="py-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-[12px] text-stitch-muted dark:text-slate-400">
        Trợ Lý Học Tập Telegram Bot &amp; Google Gemini AI
      </footer>
    </div>
  );
}
