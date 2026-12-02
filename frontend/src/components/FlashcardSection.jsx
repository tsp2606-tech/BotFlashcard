import React, { useState, useMemo, useEffect } from 'react';
import {
  RotateCw,
  CheckCircle2,
  XCircle,
  Quote,
  ArrowRight,
  RotateCcw,
  Sparkles,
  Trophy
} from 'lucide-react';

export default function FlashcardSection({ cards, mcqs = [], onReviewFinish }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [stats, setStats] = useState({ correct: 0, wrong: 0 });
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setSelectedOption(null);
    setIsAnswered(false);
    setStats({ correct: 0, wrong: 0 });
    setCompleted(false);
  }, [cards]);

  const safeCards = Array.isArray(cards) ? cards : [];
  const current = safeCards[currentIndex] || null;

  // Tạo 4 lựa chọn (1 câu đúng + 3 câu sai gây nhiễu)
  const options = useMemo(() => {
    if (!current) return [];
    const correctText = current.back;
    let wrongPool = [];

    if (Array.isArray(current.wrong_options) && current.wrong_options.length > 0) {
      wrongPool.push(...current.wrong_options);
    }

    safeCards.forEach((c, idx) => {
      if (idx !== currentIndex && c.back && c.back.trim() !== correctText.trim()) {
        wrongPool.push(c.back.trim());
      }
    });

    if (Array.isArray(mcqs)) {
      mcqs.forEach((m) => {
        if (Array.isArray(m.options)) {
          m.options.forEach((opt, idx) => {
            if (idx !== m.answer_index && opt && opt.trim() !== correctText.trim()) {
              wrongPool.push(opt.trim());
            }
          });
        }
      });
    }

    const defaultDistractors = [
      'Không thuộc phạm vi phân tích của khái niệm này',
      'Định nghĩa trái ngược với nguyên lý tài liệu gốc',
      'Chỉ đúng trong một số trường hợp ngoại lệ',
      'Chưa đủ dữ liệu để kết luận tính chính xác'
    ];
    for (const d of defaultDistractors) {
      if (wrongPool.length >= 6) break;
      if (!wrongPool.includes(d) && d !== correctText) {
        wrongPool.push(d);
      }
    }

    const uniqueWrongs = Array.from(new Set(wrongPool.filter((w) => w && w !== correctText)));
    const chosenWrongs = uniqueWrongs.slice(0, 3);

    const all = [
      { text: correctText, isCorrect: true },
      ...chosenWrongs.map((text) => ({ text, isCorrect: false }))
    ];

    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }

    return all;
  }, [currentIndex, current, safeCards, mcqs]);

  if (safeCards.length === 0 || !current) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 border border-slate-200/80 dark:border-slate-800 text-center text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
        Chưa có thẻ flashcard nào. Hãy gửi tài liệu qua Telegram Bot để bắt đầu nhé!
      </div>
    );
  }

  const handleSelectOption = (index) => {
    if (isAnswered) return;

    setSelectedOption(index);
    setIsAnswered(true);

    const isCorrect = options[index]?.isCorrect;
    if (isCorrect) {
      setStats((prev) => ({ ...prev, correct: prev.correct + 1 }));
    } else {
      setStats((prev) => ({ ...prev, wrong: prev.wrong + 1 }));
      setIsFlipped(true);
    }
  };

  const handleNext = () => {
    const nextIndex = currentIndex + 1;
    setSelectedOption(null);
    setIsAnswered(false);
    setIsFlipped(false);

    if (nextIndex < safeCards.length) {
      setCurrentIndex(nextIndex);
    } else {
      setCompleted(true);
      if (onReviewFinish) {
        onReviewFinish({
          total: safeCards.length,
          known: stats.correct,
          wrong: stats.wrong
        });
      }
    }
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setSelectedOption(null);
    setIsAnswered(false);
    setStats({ correct: 0, wrong: 0 });
    setCompleted(false);
  };

  if (completed) {
    const total = safeCards.length;
    const percentage = Math.round((stats.correct / total) * 100);
    const cheerText =
      percentage >= 80
        ? 'Xuất sắc! Bạn đã nắm rất vững nội dung bài học.'
        : percentage >= 50
        ? 'Khá tốt! Ôn thêm một lượt nữa sẽ ghi nhớ lâu hơn.'
        : 'Đừng lo nhé! Luyện lại một lượt là bạn sẽ nhớ ngay.';

    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-8 border border-slate-200/80 dark:border-slate-800 shadow-xs text-center max-w-lg mx-auto">
        <div className="w-14 h-14 sm:w-16 sm:h-16 bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-3.5">
          <Trophy className="w-7 h-7 sm:w-8 sm:h-8" />
        </div>
        <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 mb-1">
          Hoàn Thành Ôn Luyện!
        </h3>
        <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mb-5">
          {cheerText}
        </p>

        <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 rounded-2xl p-4 sm:p-5 mb-5">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Độ chính xác
          </span>
          <div className="text-3xl sm:text-4xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">
            {stats.correct} / {total}
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">
            Đạt {percentage}% điểm ghi nhớ
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-5">
          <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-100 dark:border-emerald-800/50 rounded-xl p-3">
            <span className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold">Trả lời đúng</span>
            <p className="text-2xl font-extrabold text-emerald-800 dark:text-emerald-200 mt-0.5">{stats.correct}</p>
          </div>
          <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-100 dark:border-rose-800/50 rounded-xl p-3">
            <span className="text-xs text-rose-700 dark:text-rose-300 font-semibold">Cần ôn lại</span>
            <p className="text-2xl font-extrabold text-rose-800 dark:text-rose-200 mt-0.5">{stats.wrong}</p>
          </div>
        </div>

        <button
          onClick={handleRestart}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white font-semibold text-sm rounded-xl transition shadow-xs flex items-center justify-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Luyện Tập Lại
        </button>
      </div>
    );
  }

  const optionLabels = ['A', 'B', 'C', 'D'];
  const selectedIsCorrect = selectedOption !== null && options[selectedOption]?.isCorrect;

  return (
    <div className="max-w-xl mx-auto space-y-4 sm:space-y-5">
      {/* Thanh tiến trình */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            Thẻ {currentIndex + 1} / {safeCards.length}
          </span>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="text-emerald-700 dark:text-emerald-300 font-semibold bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/25 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs">
              ✓ Đúng: {stats.correct}
            </span>
            <span className="text-rose-600 dark:text-rose-300 font-semibold bg-rose-50 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-500/25 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs">
              ✗ Sai: {stats.wrong}
            </span>
          </div>
        </div>

        <div className="w-full bg-slate-200/80 dark:bg-slate-800 rounded-full h-1.5 sm:h-2 overflow-hidden">
          <div
            className="bg-gradient-to-r from-indigo-500 to-violet-500 h-full rounded-full transition-all duration-300"
            style={{ width: `${((currentIndex + 1) / safeCards.length) * 100}%` }}
          ></div>
        </div>
      </div>

      {/* Thẻ Flashcard 3D */}
      <div
        className="w-full perspective-1000 cursor-pointer select-none"
        onClick={() => setIsFlipped(!isFlipped)}
      >
        <div
          className={`w-full grid duration-500 transform-style-3d ${
            isFlipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* Mặt trước (Câu hỏi / Thuật ngữ) */}
          <div
            className={`col-start-1 row-start-1 w-full min-h-[172px] sm:min-h-[196px] bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-indigo-100/90 dark:border-slate-800 ring-1 ring-indigo-50/80 dark:ring-slate-800/50 shadow-xs flex flex-col justify-between backface-hidden transition-colors duration-200 ${
              isFlipped ? 'pointer-events-none' : ''
            }`}
          >
            <div className="flex justify-between items-center gap-2 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-2">
              <span className="flex items-center gap-1.5 min-w-0 truncate">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Khái niệm / Câu hỏi</span>
              </span>
              <span className="text-slate-400 dark:text-slate-400 flex items-center gap-1 text-[11px] font-medium normal-case tracking-normal shrink-0">
                <RotateCw className="w-3 h-3" /> Chạm để lật
              </span>
            </div>

            <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 text-center py-3 sm:py-5 px-1 sm:px-2 leading-relaxed break-words my-auto">
              {current.front}
            </div>

            <div className="text-[11px] sm:text-xs text-slate-400 dark:text-slate-400 text-center mt-1">
              {isAnswered ? 'Chạm vào thẻ để lật xem đáp án gốc' : 'Chọn đáp án đúng bên dưới hoặc chạm để lật thẻ'}
            </div>
          </div>

          {/* Mặt sau (Đáp án gốc & Trích đoạn) */}
          <div
            className={`col-start-1 row-start-1 w-full min-h-[172px] sm:min-h-[196px] bg-indigo-50 dark:bg-slate-800/95 rounded-2xl p-4 sm:p-6 border-2 border-indigo-200 dark:border-indigo-500/40 shadow-xs flex flex-col justify-between backface-hidden rotate-y-180 transition-colors duration-200 ${
              !isFlipped ? 'pointer-events-none' : ''
            }`}
          >
            <div className="flex justify-between items-center gap-2 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300 mb-2">
              <span>Đáp án chính xác</span>
              <span className="text-indigo-400 dark:text-indigo-300/80 flex items-center gap-1 text-[11px] font-medium normal-case tracking-normal shrink-0">
                <RotateCw className="w-3 h-3" /> Lật lại
              </span>
            </div>

            <div className="my-auto py-1.5">
              <div className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 leading-relaxed mb-2.5 break-words">
                {current.back}
              </div>
              {current.quote && (
                <div className="bg-white/95 dark:bg-slate-900/80 border-l-4 border-indigo-500 p-2.5 rounded-r-lg text-xs text-slate-600 dark:text-slate-300 italic flex items-start gap-1.5 leading-relaxed">
                  <Quote className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                  <span className="break-words">Nguồn: "{current.quote}"</span>
                </div>
              )}
            </div>

            <div className="text-[11px] text-slate-400 dark:text-slate-400 text-center pt-1">
              Chạm vào thẻ để lật lại mặt trước
            </div>
          </div>
        </div>
      </div>

      {/* Phản hồi thân thiện ngay sau khi chọn */}
      {isAnswered && (
        <div
          className={`px-3.5 py-2.5 rounded-xl text-xs font-medium border flex items-center gap-2 ${
            selectedIsCorrect
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-700/50 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-700/50 text-amber-800 dark:text-amber-300'
          }`}
        >
          {selectedIsCorrect ? (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Chính xác! Bạn nhớ kiến thức này rất tốt.</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Chưa đúng rồi — thẻ đã tự lật để bạn xem lại đáp án chuẩn.</span>
            </>
          )}
        </div>
      )}

      {/* 4 Lựa chọn */}
      <div className="space-y-2.5 pt-0.5">
        <div className="text-[11px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-0.5">
          Chọn câu trả lời đúng
        </div>

        {options.map((opt, idx) => {
          const isSelected = selectedOption === idx;
          let btnStyle =
            'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-slate-50/70 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-200';
          let badgeStyle =
            'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';

          if (isAnswered) {
            if (opt.isCorrect) {
              btnStyle =
                'border-emerald-500 dark:border-emerald-500/70 bg-emerald-50 dark:bg-emerald-950/55 text-emerald-950 dark:text-emerald-200 font-semibold ring-2 ring-emerald-200/70 dark:ring-emerald-500/20';
              badgeStyle = 'bg-emerald-500 text-white';
            } else if (isSelected && !opt.isCorrect) {
              btnStyle =
                'border-rose-400 dark:border-rose-500/70 bg-rose-50 dark:bg-rose-950/55 text-rose-950 dark:text-rose-200 font-semibold ring-2 ring-rose-200/70 dark:ring-rose-500/20';
              badgeStyle = 'bg-rose-500 text-white';
            } else {
              btnStyle =
                'border-slate-200/60 dark:border-slate-800/70 bg-slate-50/60 dark:bg-slate-900/40 text-slate-400 dark:text-slate-500 opacity-65';
              badgeStyle =
                'bg-slate-200/80 dark:bg-slate-800 text-slate-400 dark:text-slate-500';
            }
          }

          return (
            <button
              key={idx}
              onClick={() => handleSelectOption(idx)}
              disabled={isAnswered}
              className={`w-full p-3 sm:p-3.5 rounded-xl border text-left transition-all flex items-start gap-2.5 sm:gap-3 shadow-2xs active:scale-[0.99] cursor-pointer disabled:cursor-default ${btnStyle}`}
            >
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 transition ${badgeStyle}`}
              >
                {optionLabels[idx]}
              </span>

              <span className="flex-1 text-[13.5px] sm:text-sm leading-relaxed break-words pt-0.5">
                {opt.text}
              </span>

              {isAnswered && opt.isCorrect && (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              )}
              {isAnswered && isSelected && !opt.isCorrect && (
                <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              )}
            </button>
          );
        })}
      </div>

      {/* Nút Chuyển tiếp câu hỏi */}
      {isAnswered && (
        <div className="pt-1">
          <button
            onClick={handleNext}
            className="w-full py-3 sm:py-3.5 px-4 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white font-bold text-sm rounded-xl transition shadow-md shadow-indigo-500/20 flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{currentIndex + 1 < safeCards.length ? 'Thẻ Tiếp Theo' : 'Xem Kết Quả Tổng Kết'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
