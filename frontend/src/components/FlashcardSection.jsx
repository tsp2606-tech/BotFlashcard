import React, { useState, useMemo } from 'react';
import { RotateCw, CheckCircle2, XCircle, Quote, AlertTriangle, ArrowRight, RotateCcw, Sparkles } from 'lucide-react';

export default function FlashcardSection({ cards, mcqs = [], onReviewFinish }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [stats, setStats] = useState({ correct: 0, wrong: 0 });
  const [completed, setCompleted] = useState(false);

  if (!cards || cards.length === 0) {
    return <div className="p-8 text-center text-slate-500">Chưa có flashcard nào.</div>;
  }

  const current = cards[currentIndex];

  // Tạo 4 lựa chọn (1 câu đúng + 3 câu sai gây nhiễu)
  const options = useMemo(() => {
    if (!current) return [];
    const correctText = current.back;
    let wrongPool = [];

    // 1. Ưu tiên lấy từ wrong_options nếu AI đã sinh sẵn
    if (Array.isArray(current.wrong_options) && current.wrong_options.length > 0) {
      wrongPool.push(...current.wrong_options);
    }

    // 2. Lấy thêm đáp án từ các thẻ flashcard khác trong cùng bộ
    if (Array.isArray(cards)) {
      cards.forEach((c, idx) => {
        if (idx !== currentIndex && c.back && c.back.trim() !== correctText.trim()) {
          wrongPool.push(c.back.trim());
        }
      });
    }

    // 3. Lấy thêm các phương án sai từ mục câu hỏi trắc nghiệm nếu còn thiếu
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

    // 4. Nếu vẫn chưa đủ 3 câu sai (tài liệu quá ngắn), bổ sung các phương án dự phòng hợp lý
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

    // Lọc trùng lặp và loại trừ câu đúng
    const uniqueWrongs = Array.from(new Set(wrongPool.filter((w) => w && w !== correctText)));

    // Chọn đúng 3 câu sai
    const chosenWrongs = uniqueWrongs.slice(0, 3);

    // Ghép 1 đúng + 3 sai
    const all = [
      { text: correctText, isCorrect: true },
      ...chosenWrongs.map((text) => ({ text, isCorrect: false }))
    ];

    // Xáo trộn ngẫu nhiên thứ tự (A, B, C, D)
    // Dùng thuật toán Fisher-Yates để đảm bảo ngẫu nhiên công bằng
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }

    return all;
  }, [currentIndex, current, cards, mcqs]);

  const handleSelectOption = (index) => {
    if (isAnswered) return;

    setSelectedOption(index);
    setIsAnswered(true);

    const isCorrect = options[index]?.isCorrect;
    if (isCorrect) {
      setStats((prev) => ({ ...prev, correct: prev.correct + 1 }));
    } else {
      setStats((prev) => ({ ...prev, wrong: prev.wrong + 1 }));
      // Nếu chọn sai, tự động lật thẻ để người học xem giải thích chi tiết
      setIsFlipped(true);
    }
  };

  const handleNext = () => {
    const nextIndex = currentIndex + 1;
    setSelectedOption(null);
    setIsAnswered(false);
    setIsFlipped(false);

    if (nextIndex < cards.length) {
      setCurrentIndex(nextIndex);
    } else {
      setCompleted(true);
      if (onReviewFinish) {
        onReviewFinish({
          total: cards.length,
          known: stats.correct + (options[selectedOption]?.isCorrect ? 1 : 0),
          wrong: stats.wrong + (!options[selectedOption]?.isCorrect ? 1 : 0)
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
    const total = cards.length;
    const percentage = Math.round((stats.correct / total) * 100);

    return (
      <div className="bg-white rounded-2xl p-6 md:p-8 border border-slate-200 shadow-sm text-center max-w-lg mx-auto">
        <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h3 className="text-2xl font-bold text-slate-800 mb-1">Hoàn Thành Ôn Luyện!</h3>
        <p className="text-slate-500 text-sm mb-6">Bạn đã hoàn thành toàn bộ câu hỏi flashcard trắc nghiệm.</p>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 mb-6">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Độ chính xác</span>
          <div className="text-4xl font-extrabold text-indigo-600 mt-1">
            {stats.correct} / {total}
          </div>
          <p className="text-xs text-slate-400 mt-1">Đạt {percentage}% điểm ghi nhớ</p>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3">
            <span className="text-xs text-emerald-700 font-semibold">Trả lời đúng</span>
            <p className="text-2xl font-extrabold text-emerald-800 mt-0.5">{stats.correct}</p>
          </div>
          <div className="bg-rose-50 border border-rose-100 rounded-xl p-3">
            <span className="text-xs text-rose-700 font-semibold">Cần ôn lại</span>
            <p className="text-2xl font-extrabold text-rose-800 mt-0.5">{stats.wrong}</p>
          </div>
        </div>

        <button
          onClick={handleRestart}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition shadow-sm flex items-center justify-center gap-2"
        >
          <RotateCcw className="w-4 h-4" />
          Luyện Tập Lại
        </button>
      </div>
    );
  }

  const optionLabels = ['A', 'B', 'C', 'D'];

  return (
    <div className="max-w-xl mx-auto space-y-5">
      {/* Thanh tiến trình */}
      <div className="flex items-center justify-between text-xs font-medium text-slate-500">
        <span className="font-semibold text-slate-700">
          Câu {currentIndex + 1} / {cards.length}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-emerald-600 font-semibold bg-emerald-50 px-2 py-0.5 rounded">
            ✓ Đúng: {stats.correct}
          </span>
          <span className="text-rose-600 font-semibold bg-rose-50 px-2 py-0.5 rounded">
            ✗ Sai: {stats.wrong}
          </span>
        </div>
      </div>

      <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
        <div
          className="bg-indigo-600 h-2 rounded-full transition-all duration-300"
          style={{ width: `${((currentIndex + 1) / cards.length) * 100}%` }}
        ></div>
      </div>

      {/* Thẻ Flashcard (Câu hỏi) */}
      <div
        className="w-full min-h-[160px] perspective-1000 cursor-pointer"
        onClick={() => setIsFlipped(!isFlipped)}
      >
        <div
          className={`w-full h-full relative duration-500 transform-style-3d ${
            isFlipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* Mặt trước (Câu hỏi / Thuật ngữ) */}
          <div className="w-full bg-white rounded-2xl p-5 border-2 border-indigo-100 shadow-sm flex flex-col justify-between backface-hidden">
            <div className="flex justify-between items-center text-xs font-semibold uppercase tracking-wider text-indigo-500 mb-3">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Khái niệm / Câu hỏi
              </span>
              <span className="text-slate-400 flex items-center gap-1 text-[11px] lowercase">
                <RotateCw className="w-3 h-3" /> chạm để lật
              </span>
            </div>

            <div className="text-lg font-bold text-slate-900 text-center py-4 px-2 leading-relaxed">
              {current.front}
            </div>

            <div className="text-[11px] text-slate-400 text-center italic mt-1">
              {isAnswered ? 'Đã trả lời • Chạm thẻ để lật xem đáp án gốc' : '👇 Hãy chọn 1 trong 4 đáp án bên dưới'}
            </div>
          </div>

          {/* Mặt sau (Đáp án gốc & Trích đoạn) */}
          <div className="absolute inset-0 w-full h-full bg-indigo-50/95 rounded-2xl p-5 border-2 border-indigo-200 shadow-sm flex flex-col justify-between backface-hidden rotate-y-180 overflow-y-auto">
            <div className="flex justify-between items-center text-xs font-semibold uppercase tracking-wider text-indigo-600 mb-2">
              <span>Đáp án chính xác</span>
              <span className="text-indigo-400 flex items-center gap-1 text-[11px] lowercase">
                <RotateCw className="w-3 h-3" /> lật lại
              </span>
            </div>

            <div className="my-auto py-2">
              <div className="text-base font-semibold text-slate-900 mb-2">
                {current.back}
              </div>
              {current.quote && (
                <div className="bg-white/90 border-l-4 border-indigo-500 p-2.5 rounded text-xs text-slate-600 italic flex items-start gap-1.5">
                  <Quote className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                  <span>Nguồn: "{current.quote}"</span>
                </div>
              )}
            </div>

            <div className="text-[11px] text-slate-400 text-center">
              Chạm vào thẻ để lật lại mặt trước
            </div>
          </div>
        </div>
      </div>

      {/* 4 Lựa chọn (1 Đúng, 3 Sai) */}
      <div className="space-y-2.5 pt-1">
        <div className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">
          Lựa chọn câu trả lời đúng (1 đúng, 3 sai):
        </div>

        {options.map((opt, idx) => {
          const isSelected = selectedOption === idx;
          let btnStyle = 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50 text-slate-800';
          let badgeStyle = 'bg-slate-100 text-slate-600';

          if (isAnswered) {
            if (opt.isCorrect) {
              // Câu đúng luôn tô màu xanh lá
              btnStyle = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-semibold ring-2 ring-emerald-200';
              badgeStyle = 'bg-emerald-500 text-white';
            } else if (isSelected && !opt.isCorrect) {
              // Câu người dùng chọn sai tô màu đỏ
              btnStyle = 'border-rose-400 bg-rose-50 text-rose-900 font-semibold ring-2 ring-rose-200';
              badgeStyle = 'bg-rose-500 text-white';
            } else {
              // Các câu sai khác làm mờ đi
              btnStyle = 'border-slate-200 bg-slate-50/60 text-slate-400 opacity-60';
              badgeStyle = 'bg-slate-200 text-slate-400';
            }
          }

          return (
            <button
              key={idx}
              onClick={() => handleSelectOption(idx)}
              disabled={isAnswered}
              className={`w-full p-3.5 rounded-xl border text-left transition flex items-center gap-3 shadow-xs ${btnStyle}`}
            >
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 transition ${badgeStyle}`}
              >
                {optionLabels[idx]}
              </span>

              <span className="flex-1 text-sm leading-snug">
                {opt.text}
              </span>

              {isAnswered && opt.isCorrect && (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              )}
              {isAnswered && isSelected && !opt.isCorrect && (
                <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {/* Nút Chuyển tiếp câu hỏi */}
      {isAnswered && (
        <div className="pt-2 animate-in fade-in duration-200">
          <button
            onClick={handleNext}
            className="w-full py-3.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition shadow-md flex items-center justify-center gap-2"
          >
            <span>{currentIndex + 1 < cards.length ? 'Thẻ Tiếp Theo' : 'Xem Kết Quả Tổng Kết'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
