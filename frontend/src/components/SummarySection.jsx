import React from 'react';
import { BookOpen, ArrowRight } from 'lucide-react';

export default function SummarySection({
  summary = [],
  flashcardCount = 0,
  onStartFlashcards
}) {
  return (
    <section className="max-w-xl mx-auto bg-stitch-card dark:bg-[#1e293b] rounded-2xl p-4 sm:p-6 hairline-card space-y-4">
      <div className="flex items-center gap-2.5 pb-1">
        <div className="w-9 h-9 rounded-xl bg-stitch-primary-fixed dark:bg-indigo-500/20 text-stitch-primary dark:text-indigo-300 flex items-center justify-center shrink-0">
          <BookOpen className="w-4.5 h-4.5" />
        </div>
        <div>
          <h3 className="text-[16px] sm:text-[18px] font-bold text-stitch-ink dark:text-slate-100 tracking-tight">
            Tóm Tắt Cốt Lõi Bài Giảng
          </h3>
          <p className="text-[12px] text-stitch-muted dark:text-slate-400">
            Đọc nhanh ý chính trước khi luyện Flashcard
          </p>
        </div>
      </div>

      {summary.length > 0 ? (
        <div className="space-y-3">
          {summary.map((item, idx) => (
            <div
              key={idx}
              className="p-3.5 sm:p-4 bg-stitch-low/80 dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60 rounded-xl space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-stitch-primary-fixed dark:bg-indigo-500/25 text-stitch-on-primary-fixed dark:text-indigo-200 text-[11.5px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <p className="text-stitch-ink dark:text-slate-100 font-medium text-[14px] leading-relaxed">
                  {item.text}
                </p>
              </div>
              {item.quote && (
                <div className="ml-8 border-l-3 border-stitch-indigo dark:border-indigo-400 pl-3 text-[12px] text-stitch-muted dark:text-slate-300 italic leading-relaxed">
                  &ldquo;{item.quote}&rdquo;
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-stitch-muted dark:text-slate-400 text-center py-6">
          Chưa có nội dung tóm tắt cho bài học này.
        </p>
      )}

      {flashcardCount > 0 && (
        <div className="pt-1">
          <button
            type="button"
            onClick={onStartFlashcards}
            className="w-full py-3.5 px-4 bg-stitch-indigo hover:bg-stitch-primary active:scale-[0.98] text-white font-semibold text-[14px] rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
          >
            <span>Bắt đầu ôn {flashcardCount} thẻ Flashcard</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      )}
    </section>
  );
}
