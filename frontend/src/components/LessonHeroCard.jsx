import React from 'react';
import { Share2, Trash2, Users } from 'lucide-react';

export default function LessonHeroCard({
  activeDeck,
  lessons = [],
  selectedLessonId,
  onSelectLesson,
  srsSummary,
  reviewStats,
  isSharedMode = false,
  sharingLoading = false,
  onCreateShare,
  onRequestDelete
}) {
  const flashcardCount = activeDeck?.flashcards?.length || 0;
  const totalAllCards = lessons.reduce((sum, l) => sum + (l.flashcards?.length || 0), 0);

  return (
    <section className="bg-stitch-card dark:bg-[#1e293b] rounded-2xl p-4 sm:p-5 hairline-card flex flex-col gap-3">
      {/* Top Row: Topic Badge + Class Share Button */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {isSharedMode ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30 text-[11px] font-bold tracking-wide uppercase">
              <Users className="w-3 h-3 shrink-0" />
              <span>Bộ thẻ chia sẻ • Chỉ ôn tập</span>
            </span>
          ) : (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-stitch-primary-fixed dark:bg-indigo-500/20 text-stitch-on-primary-fixed dark:text-indigo-300 text-[11px] font-bold tracking-wide uppercase">
              CHỦ ĐỀ ĐANG HỌC
            </span>
          )}
        </div>

        {flashcardCount > 0 && (
          <button
            type="button"
            onClick={onCreateShare}
            disabled={sharingLoading}
            title="Tạo link chia sẻ chế độ chỉ-xem"
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stitch-low dark:bg-[#334155] hover:bg-stitch-container dark:hover:bg-slate-600 text-stitch-muted dark:text-slate-200 text-xs font-semibold transition-all active:scale-95 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" />
            <span>{sharingLoading ? 'Đang tạo...' : 'Chia sẻ'}</span>
          </button>
        )}
      </div>

      {/* Lesson Title */}
      <h2 className="text-[19px] sm:text-[22px] font-bold text-stitch-ink dark:text-slate-100 leading-snug tracking-tight break-words">
        {activeDeck.title}
      </h2>

      {/* Semantic SRS Stats Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-stitch-muted dark:text-slate-400 tabular-nums">
          <span>{flashcardCount} thẻ</span>
          <span className="opacity-50">•</span>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
            Đã thuộc: {srsSummary.mastered}
          </span>
          <span className="opacity-50">•</span>
          <span className="font-semibold text-amber-600 dark:text-amber-400">
            Đang nhớ: {srsSummary.learning}
          </span>
          <span className="opacity-50">•</span>
          <span>Mới: {srsSummary.fresh}</span>

          {srsSummary.due > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-stitch-tertiary-fixed dark:bg-amber-500/20 text-[#653e00] dark:text-amber-300 text-[11px] font-bold whitespace-nowrap">
              {srsSummary.due} thẻ đến hạn
            </span>
          )}
        </div>

        {reviewStats && reviewStats.total > 0 && (
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/25 text-[11px] font-bold tabular-nums">
            Vừa đạt: {reviewStats.known}/{reviewStats.total} (
            {Math.round((reviewStats.known / reviewStats.total) * 100)}%)
          </span>
        )}
      </div>

      {/* Separated Lesson Selector Header + Scrollable Pills */}
      {lessons.length > 1 && (
        <div className="pt-2.5 border-t border-slate-200/70 dark:border-[#334155] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-stitch-muted dark:text-slate-400">
              Chọn bài ôn tập ({lessons.length} bài)
            </span>
            {!isSharedMode && activeDeck.isSingleLesson && (
              <button
                type="button"
                onClick={onRequestDelete}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-[12px] font-semibold transition-all active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Xóa bài này</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 -mx-0.5 px-0.5">
            <button
              type="button"
              onClick={() => onSelectLesson('all')}
              className={`shrink-0 px-3 py-1.5 rounded-full text-[12px] transition-all cursor-pointer whitespace-nowrap ${
                selectedLessonId === 'all'
                  ? 'bg-stitch-primary dark:bg-indigo-600 text-white font-semibold shadow-xs'
                  : 'bg-stitch-low dark:bg-[#334155] text-stitch-muted dark:text-slate-200 font-medium hover:bg-stitch-container dark:hover:bg-slate-600'
              }`}
            >
              Tất cả ({totalAllCards})
            </button>

            {lessons.map((l, idx) => {
              const isSelected = String(selectedLessonId) === String(l.lesson_id);
              const rawTitle = l.title || `Bài ${idx + 1}`;
              const shortName = rawTitle.length > 24 ? `${rawTitle.slice(0, 24)}…` : rawTitle;
              return (
                <button
                  key={l.lesson_id || idx}
                  type="button"
                  onClick={() => onSelectLesson(l.lesson_id)}
                  title={l.title}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-[12px] transition-all cursor-pointer max-w-[230px] truncate ${
                    isSelected
                      ? 'bg-stitch-primary dark:bg-indigo-600 text-white font-semibold shadow-xs'
                      : 'bg-stitch-low dark:bg-[#334155] text-stitch-muted dark:text-slate-200 font-medium hover:bg-stitch-container dark:hover:bg-slate-600'
                  }`}
                >
                  {idx + 1}. {shortName} ({l.flashcards?.length || 0})
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
