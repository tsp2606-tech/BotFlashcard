import React, { useState } from 'react';
import { RotateCw, CheckCircle2, XCircle, Quote, AlertTriangle } from 'lucide-react';

export default function FlashcardSection({ cards, onReviewFinish }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [stats, setStats] = useState({ known: 0, reviewAgain: 0 });
  const [completed, setCompleted] = useState(false);

  if (!cards || cards.length === 0) {
    return <div className="p-8 text-center text-slate-500">Chưa có flashcard nào.</div>;
  }

  const current = cards[currentIndex];

  const handleNext = (known) => {
    setStats((prev) => ({
      known: known ? prev.known + 1 : prev.known,
      reviewAgain: !known ? prev.reviewAgain + 1 : prev.reviewAgain
    }));

    setIsFlipped(false);
    if (currentIndex + 1 < cards.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setCompleted(true);
      if (onReviewFinish) {
        onReviewFinish({
          total: cards.length,
          known: known ? stats.known + 1 : stats.known,
          wrong: !known ? stats.reviewAgain + 1 : stats.reviewAgain
        });
      }
    }
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setStats({ known: 0, reviewAgain: 0 });
    setCompleted(false);
  };

  if (completed) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm text-center max-w-lg mx-auto">
        <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h3 className="text-2xl font-bold text-slate-800 mb-2">Hoàn Thành Buổi Ôn!</h3>
        <p className="text-slate-600 mb-6">Bạn đã xem hết tất cả các thẻ flashcard.</p>
        
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4">
            <span className="text-sm text-emerald-700 font-medium">Đã Nhớ</span>
            <p className="text-3xl font-extrabold text-emerald-800 mt-1">{stats.known}</p>
          </div>
          <div className="bg-amber-50 border border-amber-100 rounded-xl p-4">
            <span className="text-sm text-amber-700 font-medium">Cần Ôn Lại</span>
            <p className="text-3xl font-extrabold text-amber-800 mt-1">{stats.reviewAgain}</p>
          </div>
        </div>

        <button
          onClick={handleRestart}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition shadow-sm"
        >
          Luyện Tập Lại
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto">
      {/* Thanh tiến trình */}
      <div className="flex items-center justify-between mb-3 text-sm font-medium text-slate-500">
        <span>Thẻ {currentIndex + 1} / {cards.length}</span>
        <span className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full flex items-center gap-1">
          <AlertTriangle className="w-3 h-3" /> Cần kiểm tra
        </span>
      </div>
      <div className="w-full bg-slate-200 rounded-full h-2 mb-6 overflow-hidden">
        <div
          className="bg-indigo-600 h-2 rounded-full transition-all duration-300"
          style={{ width: `${((currentIndex + 1) / cards.length) * 100}%` }}
        ></div>
      </div>

      {/* Thẻ 3D Flip */}
      <div
        className="w-full h-80 perspective-1000 cursor-pointer mb-6"
        onClick={() => setIsFlipped(!isFlipped)}
      >
        <div
          className={`w-full h-full relative duration-500 transform-style-3d ${
            isFlipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* Mặt trước */}
          <div className="absolute inset-0 w-full h-full bg-white rounded-2xl p-6 border-2 border-indigo-100 shadow-md flex flex-col justify-between backface-hidden">
            <div className="flex justify-between items-center text-xs font-semibold uppercase tracking-wider text-indigo-500">
              <span>Mặt trước (Câu hỏi)</span>
              <span className="text-slate-400 flex items-center gap-1">
                <RotateCw className="w-3.5 h-3.5" /> Bấm để lật
              </span>
            </div>
            <div className="text-xl font-bold text-slate-800 text-center px-4 my-auto">
              {current.front}
            </div>
            <div className="text-xs text-slate-400 text-center italic">
              Chạm vào thẻ để xem đáp án và trích đoạn nguồn
            </div>
          </div>

          {/* Mặt sau */}
          <div className="absolute inset-0 w-full h-full bg-indigo-50 rounded-2xl p-6 border-2 border-indigo-200 shadow-md flex flex-col justify-between backface-hidden rotate-y-180">
            <div className="flex justify-between items-center text-xs font-semibold uppercase tracking-wider text-indigo-600">
              <span>Mặt sau (Đáp án)</span>
              <span className="text-indigo-400 flex items-center gap-1">
                <RotateCw className="w-3.5 h-3.5" /> Bấm để lật lại
              </span>
            </div>
            
            <div className="my-auto overflow-y-auto max-h-40 px-2">
              <div className="text-lg font-semibold text-slate-900 mb-3">
                {current.back}
              </div>
              {current.quote && (
                <div className="bg-white/80 border-l-4 border-indigo-500 p-2.5 rounded text-xs text-slate-600 italic flex items-start gap-1.5">
                  <Quote className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                  <span>Nguồn: "{current.quote}"</span>
                </div>
              )}
            </div>

            <div className="text-xs text-slate-400 text-center">
              Chọn mức độ ghi nhớ bên dưới
            </div>
          </div>
        </div>
      </div>

      {/* Điều khiển */}
      <div className="flex gap-4">
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleNext(false);
          }}
          className="flex-1 py-3 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold flex items-center justify-center gap-2 transition"
        >
          <XCircle className="w-5 h-5 text-rose-500" />
          Chưa Nhớ
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleNext(true);
          }}
          className="flex-1 py-3 px-4 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold flex items-center justify-center gap-2 transition"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          Đã Nhớ Rõ
        </button>
      </div>
    </div>
  );
}
