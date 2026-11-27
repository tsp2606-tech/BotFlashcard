import React, { useState } from 'react';
import { CheckCircle2, XCircle, HelpCircle, Quote, ArrowRight, RotateCcw } from 'lucide-react';

export default function MCQSection({ questions }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [isFinished, setIsFinished] = useState(false);

  if (!questions || questions.length === 0) {
    return <div className="p-8 text-center text-slate-500">Chưa có câu hỏi trắc nghiệm nào.</div>;
  }

  const current = questions[currentIndex];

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
    if (currentIndex + 1 < questions.length) {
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
    const percentage = Math.round((score / questions.length) * 100);
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm text-center max-w-lg mx-auto">
        <div className="w-16 h-16 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <HelpCircle className="w-8 h-8" />
        </div>
        <h3 className="text-2xl font-bold text-slate-800 mb-1">Kết Quả Bài Trắc Nghiệm</h3>
        <p className="text-slate-500 mb-6">Bạn đã hoàn thành tất cả các câu hỏi trắc nghiệm.</p>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 mb-6">
          <span className="text-sm font-medium text-slate-500">Điểm số đạt được</span>
          <div className="text-4xl font-extrabold text-indigo-600 mt-2">
            {score} / {questions.length}
          </div>
          <p className="text-xs text-slate-400 mt-1">Độ chính xác: {percentage}%</p>
        </div>

        <button
          onClick={handleRestart}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition flex items-center justify-center gap-2"
        >
          <RotateCcw className="w-5 h-5" />
          Làm Lại Bài Trắc Nghiệm
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto bg-white rounded-2xl p-6 md:p-8 border border-slate-200 shadow-sm">
      {/* Header câu hỏi */}
      <div className="flex justify-between items-center mb-4">
        <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full">
          Câu {currentIndex + 1} / {questions.length}
        </span>
        <span className="text-sm font-semibold text-slate-500">
          Điểm: {score}
        </span>
      </div>

      <h3 className="text-lg md:text-xl font-bold text-slate-900 mb-6">
        {current.question}
      </h3>

      {/* Danh sách 4 lựa chọn */}
      <div className="space-y-3 mb-6">
        {current.options.map((opt, idx) => {
          let style = "border-slate-200 hover:border-indigo-300 hover:bg-slate-50 text-slate-800";
          if (selectedOption === idx) {
            style = "border-indigo-600 bg-indigo-50/60 text-indigo-900 font-semibold";
          }
          if (isSubmitted) {
            if (idx === current.answer_index) {
              style = "border-emerald-500 bg-emerald-50 text-emerald-900 font-semibold";
            } else if (selectedOption === idx) {
              style = "border-rose-500 bg-rose-50 text-rose-900";
            } else {
              style = "border-slate-100 opacity-50";
            }
          }

          return (
            <button
              key={idx}
              onClick={() => handleSelect(idx)}
              disabled={isSubmitted}
              className={`w-full text-left p-4 rounded-xl border-2 transition flex items-center justify-between text-sm md:text-base ${style}`}
            >
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-xs shrink-0">
                  {String.fromCharCode(65 + idx)}
                </span>
                <span>{opt}</span>
              </div>
              {isSubmitted && idx === current.answer_index && (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              )}
              {isSubmitted && selectedOption === idx && idx !== current.answer_index && (
                <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {/* Giải thích & Nguồn sau khi nộp */}
      {isSubmitted && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-6 text-sm">
          <div className="font-semibold text-slate-800 mb-1 flex items-center gap-1.5">
            <span>Giải thích đáp án:</span>
          </div>
          <p className="text-slate-600 mb-3">{current.explanation}</p>
          {current.quote && (
            <div className="border-l-4 border-indigo-400 bg-white p-2.5 rounded text-xs text-slate-600 italic flex items-start gap-1.5">
              <Quote className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              <span>Trích nguồn: "{current.quote}"</span>
            </div>
          )}
        </div>
      )}

      {/* Nút hành động */}
      {!isSubmitted ? (
        <button
          onClick={handleCheck}
          disabled={selectedOption === null}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-semibold rounded-xl transition"
        >
          Kiểm Tra Đáp Án
        </button>
      ) : (
        <button
          onClick={handleNext}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition flex items-center justify-center gap-2"
        >
          <span>Câu Tiếp Theo</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
