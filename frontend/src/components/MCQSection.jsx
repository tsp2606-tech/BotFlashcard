import React, { useState, useEffect } from 'react';
import { CheckCircle2, XCircle, HelpCircle, Quote, ArrowRight, RotateCcw } from 'lucide-react';

export default function MCQSection({ questions }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [isFinished, setIsFinished] = useState(false);

  useEffect(() => {
    setCurrentIndex(0);
    setSelectedOption(null);
    setIsSubmitted(false);
    setScore(0);
    setIsFinished(false);
  }, [questions]);

  const safeQuestions = Array.isArray(questions) ? questions : [];
  if (safeQuestions.length === 0) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-200/80 text-center text-sm text-slate-500 max-w-2xl mx-auto">
        Chưa có câu hỏi trắc nghiệm nào.
      </div>
    );
  }

  const current = safeQuestions[currentIndex] || safeQuestions[0];

  const handleSelect = (index) => {
    if (isSubmitted) return;
    setSelectedOption(index);
  };

  const handleCheck = () => {
    if (selectedOption === null) return;
    setIsSubmitted(true);
    if (selectedOption === current.answer_index) {
      setScore((prev) => prev + 1);
    }
  };

  const handleNext = () => {
    setSelectedOption(null);
    setIsSubmitted(false);
    if (currentIndex + 1 < safeQuestions.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setIsFinished(true);
    }
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setSelectedOption(null);
    setIsSubmitted(false);
    setScore(0);
    setIsFinished(false);
  };

  if (isFinished) {
    const percentage = Math.round((score / safeQuestions.length) * 100);
    return (
      <div className="bg-white rounded-2xl p-5 sm:p-8 border border-slate-200/80 shadow-xs text-center max-w-lg mx-auto">
        <div className="w-14 h-14 sm:w-16 sm:h-16 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-3.5">
          <HelpCircle className="w-7 h-7 sm:w-8 sm:h-8" />
        </div>
        <h3 className="text-xl sm:text-2xl font-bold text-slate-800 mb-1">Kết Quả Bài Trắc Nghiệm</h3>
        <p className="text-slate-500 text-xs sm:text-sm mb-5">
          Bạn đã hoàn thành tất cả các câu hỏi trắc nghiệm.
        </p>

        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 mb-5">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Điểm số đạt được</span>
          <div className="text-3xl sm:text-4xl font-extrabold text-indigo-600 mt-1.5">
            {score} / {safeQuestions.length}
          </div>
          <p className="text-xs text-slate-400 mt-1">Độ chính xác: {percentage}%</p>
        </div>

        <button
          onClick={handleRestart}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white font-semibold text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Làm Lại Bài Trắc Nghiệm
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto bg-white rounded-2xl p-4 sm:p-6 md:p-8 border border-slate-200/80 shadow-xs">
      {/* Header câu hỏi & thanh tiến trình */}
      <div className="space-y-2.5 mb-5">
        <div className="flex justify-between items-center gap-2">
          <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full">
            Câu {currentIndex + 1} / {safeQuestions.length}
          </span>
          <span className="text-xs sm:text-sm font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full">
            Điểm: {score}
          </span>
        </div>
        <div className="w-full bg-slate-200/80 rounded-full h-1.5 overflow-hidden">
          <div
            className="bg-gradient-to-r from-indigo-600 to-violet-500 h-full rounded-full transition-all duration-300"
            style={{ width: `${((currentIndex + 1) / safeQuestions.length) * 100}%` }}
          ></div>
        </div>
      </div>

      <h3 className="text-base sm:text-lg md:text-xl font-bold text-slate-900 leading-relaxed mb-5 break-words">
        {current.question}
      </h3>

      {/* Danh sách 4 lựa chọn */}
      <div className="space-y-2.5 sm:space-y-3 mb-5">
        {current.options.map((opt, idx) => {
          let style = 'border-slate-200/90 hover:border-indigo-300 hover:bg-slate-50/70 text-slate-800';
          let badgeStyle = 'bg-slate-100 text-slate-600';

          if (selectedOption === idx) {
            style = 'border-indigo-600 bg-indigo-50/70 text-indigo-950 font-semibold';
            badgeStyle = 'bg-indigo-600 text-white';
          }
          if (isSubmitted) {
            if (idx === current.answer_index) {
              style = 'border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold';
              badgeStyle = 'bg-emerald-500 text-white';
            } else if (selectedOption === idx) {
              style = 'border-rose-500 bg-rose-50 text-rose-950 font-semibold';
              badgeStyle = 'bg-rose-500 text-white';
            } else {
              style = 'border-slate-100 opacity-55';
              badgeStyle = 'bg-slate-100 text-slate-400';
            }
          }

          return (
            <button
              key={idx}
              onClick={() => handleSelect(idx)}
              disabled={isSubmitted}
              className={`w-full text-left p-3 sm:p-4 rounded-xl border-2 transition-all flex items-start justify-between gap-2.5 active:scale-[0.99] cursor-pointer disabled:cursor-default ${style}`}
            >
              <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 transition ${badgeStyle}`}>
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="text-[13px] sm:text-sm md:text-base leading-relaxed break-words pt-0.5">
                  {opt}
                </span>
              </div>
              {isSubmitted && idx === current.answer_index && (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              )}
              {isSubmitted && selectedOption === idx && idx !== current.answer_index && (
                <XCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
              )}
            </button>
          );
        })}
      </div>

      {/* Giải thích & Nguồn sau khi nộp */}
      {isSubmitted && (
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 sm:p-4 mb-5 text-[13px] sm:text-sm">
          <div className="font-semibold text-slate-800 mb-1">Giải thích đáp án:</div>
          <p className="text-slate-600 leading-relaxed mb-2.5 break-words">{current.explanation}</p>
          {current.quote && (
            <div className="border-l-4 border-indigo-400 bg-white p-2.5 rounded-r-lg text-xs text-slate-600 italic flex items-start gap-1.5 leading-relaxed">
              <Quote className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
              <span className="break-words">Trích nguồn: "{current.quote}"</span>
            </div>
          )}
        </div>
      )}

      {/* Nút hành động */}
      {!isSubmitted ? (
        <button
          onClick={handleCheck}
          disabled={selectedOption === null}
          className="w-full py-3 sm:py-3.5 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] disabled:opacity-40 text-white font-semibold text-sm rounded-xl transition cursor-pointer disabled:cursor-not-allowed"
        >
          Kiểm Tra Đáp Án
        </button>
      ) : (
        <button
          onClick={handleNext}
          className="w-full py-3 sm:py-3.5 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white font-semibold text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>{currentIndex + 1 < safeQuestions.length ? 'Câu Tiếp Theo' : 'Xem Kết Quả'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
