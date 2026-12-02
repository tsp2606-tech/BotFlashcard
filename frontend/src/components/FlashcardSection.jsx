import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  RotateCw,
  CheckCircle2,
  XCircle,
  Quote,
  ArrowRight,
  RotateCcw,
  Sparkles,
  Trophy,
  ListChecks,
  Layers,
  Flame,
  Lightbulb
} from 'lucide-react';

function getSrsPriority(card, srsProgress, nowMs) {
  const p = srsProgress?.[String(card.id)];
  if (!p) return 2; // Thẻ mới
  const isDue = p.nextReviewAt ? new Date(p.nextReviewAt).getTime() <= nowMs : false;
  if (p.level !== 'mastered' && isDue) return 0; // Hay quên + đến hạn -> ưu tiên cao nhất
  if (p.level !== 'mastered') return 1; // Đang nhớ
  if (isDue) return 3; // Đã thuộc nhưng đến hạn ôn lại
  return 4; // Đã thuộc, chưa đến hạn
}

function sortDeckBySrs(cards, srsProgress) {
  if (!Array.isArray(cards) || cards.length === 0) return [];
  const nowMs = Date.now();
  return [...cards].sort((a, b) => {
    const pa = getSrsPriority(a, srsProgress, nowMs);
    const pb = getSrsPriority(b, srsProgress, nowMs);
    if (pa !== pb) return pa - pb;
    const wa = Number(srsProgress?.[String(a.id)]?.wrongCount) || 0;
    const wb = Number(srsProgress?.[String(b.id)]?.wrongCount) || 0;
    return wb - wa;
  });
}

function getInitialStudyMode() {
  try {
    const saved = localStorage.getItem('study_flashcard_mode');
    if (saved === 'quiz' || saved === 'swipe') return saved;
  } catch {
    // ignore
  }
  return 'quiz';
}

function getMasteryBadge(progress) {
  if (!progress) {
    return {
      label: 'Mới',
      cls: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700'
    };
  }
  const isDue = progress.nextReviewAt && new Date(progress.nextReviewAt).getTime() <= Date.now();
  if (progress.level === 'mastered') {
    return {
      label: isDue ? 'Ôn lại' : 'Đã thuộc',
      cls: isDue
        ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
        : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
    };
  }
  return {
    label: isDue ? 'Cần ôn' : 'Đang nhớ',
    cls: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
  };
}

export default function FlashcardSection({
  cards,
  mcqs = [],
  srsProgress = {},
  onCardReview,
  onReviewFinish
}) {
  const [studyMode, setStudyMode] = useState(getInitialStudyMode); // 'quiz' | 'swipe'
  const [sessionCards, setSessionCards] = useState(() => sortDeckBySrs(cards, srsProgress));
  const [isRetryRound, setIsRetryRound] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [stats, setStats] = useState({ correct: 0, wrong: 0 });
  const [missedCards, setMissedCards] = useState([]);
  const [completed, setCompleted] = useState(false);

  // State cho cử chỉ vuốt trái/phải ở chế độ Tự nhớ & Vuốt
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const pointerStartRef = useRef(null);
  const didSwipeDragRef = useRef(false);
  const srsRef = useRef(srsProgress);
  srsRef.current = srsProgress;

  // Khởi tạo lại bộ thẻ ưu tiên theo SRS mỗi khi đổi bài học (cards thay đổi)
  useEffect(() => {
    setSessionCards(sortDeckBySrs(cards, srsRef.current));
    setIsRetryRound(false);
    setCurrentIndex(0);
    setIsFlipped(false);
    setSelectedOption(null);
    setIsAnswered(false);
    setStats({ correct: 0, wrong: 0 });
    setMissedCards([]);
    setCompleted(false);
    setDragOffsetX(0);
    setIsDragging(false);
  }, [cards]);

  const handleModeChange = (mode) => {
    if (mode === studyMode) return;
    setStudyMode(mode);
    try {
      localStorage.setItem('study_flashcard_mode', mode);
    } catch {
      // ignore
    }
    setIsFlipped(false);
    setSelectedOption(null);
    setIsAnswered(false);
    setDragOffsetX(0);
    setIsDragging(false);
  };

  const safeCards = Array.isArray(sessionCards) ? sessionCards : [];
  const current = safeCards[currentIndex] || null;

  // Tạo 4 lựa chọn cho chế độ Quiz (1 đúng + 3 sai)
  const options = useMemo(() => {
    if (!current || studyMode !== 'quiz') return [];
    const correctText = current.back;
    let wrongPool = [];

    if (Array.isArray(current.wrong_options) && current.wrong_options.length > 0) {
      wrongPool.push(...current.wrong_options);
    }

    (Array.isArray(cards) ? cards : []).forEach((c) => {
      if (String(c.id) !== String(current.id) && c.back && c.back.trim() !== correctText.trim()) {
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
  }, [currentIndex, current, cards, mcqs, studyMode]);

  if (!Array.isArray(cards) || cards.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 border border-slate-200/80 dark:border-slate-800 text-center text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
        Chưa có thẻ flashcard nào. Hãy gửi tài liệu qua Telegram Bot để bắt đầu nhé!
      </div>
    );
  }

  // Ghi nhận kết quả ở chế độ Quiz
  const handleSelectOption = (index) => {
    if (isAnswered || !current) return;

    setSelectedOption(index);
    setIsAnswered(true);

    const isCorrect = Boolean(options[index]?.isCorrect);
    onCardReview?.(current.id, isCorrect);

    if (isCorrect) {
      setStats((prev) => ({ ...prev, correct: prev.correct + 1 }));
    } else {
      setStats((prev) => ({ ...prev, wrong: prev.wrong + 1 }));
      setMissedCards((prev) => (prev.some((c) => c.id === current.id) ? prev : [...prev, current]));
      setIsFlipped(true);
    }
  };

  // Chuyển sang thẻ tiếp theo (hoặc kết thúc lượt)
  const advanceToNext = (finalCorrect, finalWrong) => {
    const nextIndex = currentIndex + 1;
    setSelectedOption(null);
    setIsAnswered(false);
    setIsFlipped(false);
    setDragOffsetX(0);
    setIsDragging(false);

    if (nextIndex < safeCards.length) {
      setCurrentIndex(nextIndex);
    } else {
      setCompleted(true);
      onReviewFinish?.({
        total: safeCards.length,
        known: finalCorrect,
        wrong: finalWrong
      });
    }
  };

  const handleNext = () => {
    advanceToNext(stats.correct, stats.wrong);
  };

  // Đánh giá ở chế độ Tự nhớ & Vuốt (phải = Đã nhớ, trái = Chưa nhớ)
  const handleSwipeDecision = (remembered) => {
    if (!current || completed) return;
    onCardReview?.(current.id, remembered);

    const nextCorrect = stats.correct + (remembered ? 1 : 0);
    const nextWrong = stats.wrong + (remembered ? 0 : 1);
    setStats({ correct: nextCorrect, wrong: nextWrong });

    if (!remembered) {
      setMissedCards((prev) => (prev.some((c) => c.id === current.id) ? prev : [...prev, current]));
    }

    advanceToNext(nextCorrect, nextWrong);
  };

  // Xử lý kéo vuốt bằng chuột hoặc ngón tay
  const handlePointerDown = (e) => {
    if (studyMode !== 'swipe') return;
    if (e.button && e.button !== 0) return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY, lockedAxis: null };
    didSwipeDragRef.current = false;
  };

  const handlePointerMove = (e) => {
    if (studyMode !== 'swipe' || !pointerStartRef.current) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;

    if (!pointerStartRef.current.lockedAxis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        pointerStartRef.current.lockedAxis = 'x';
        setIsDragging(true);
        didSwipeDragRef.current = true;
      } else {
        pointerStartRef.current.lockedAxis = 'y';
        return;
      }
    }

    if (pointerStartRef.current.lockedAxis === 'x') {
      const clamped = Math.max(-160, Math.min(160, dx));
      setDragOffsetX(clamped);
    }
  };

  const handlePointerEnd = () => {
    if (studyMode !== 'swipe' || !pointerStartRef.current) return;
    const wasHorizontal = pointerStartRef.current.lockedAxis === 'x';
    pointerStartRef.current = null;
    setIsDragging(false);

    if (wasHorizontal) {
      if (dragOffsetX >= 72) {
        handleSwipeDecision(true);
        return;
      }
      if (dragOffsetX <= -72) {
        handleSwipeDecision(false);
        return;
      }
    }
    setDragOffsetX(0);
  };

  const handleCardClick = () => {
    if (didSwipeDragRef.current) {
      didSwipeDragRef.current = false;
      return;
    }
    setIsFlipped((prev) => !prev);
  };

  // Bắt đầu lại toàn bộ bộ thẻ (sắp xếp lại ưu tiên SRS)
  const handleRestartAll = () => {
    setSessionCards(sortDeckBySrs(cards, srsProgress));
    setIsRetryRound(false);
    setCurrentIndex(0);
    setIsFlipped(false);
    setSelectedOption(null);
    setIsAnswered(false);
    setStats({ correct: 0, wrong: 0 });
    setMissedCards([]);
    setCompleted(false);
    setDragOffsetX(0);
  };

  // Ôn lại riêng các thẻ vừa làm sai / chưa nhớ
  const handleRetryMissed = () => {
    if (missedCards.length === 0) return;
    setSessionCards([...missedCards]);
    setIsRetryRound(true);
    setCurrentIndex(0);
    setIsFlipped(false);
    setSelectedOption(null);
    setIsAnswered(false);
    setStats({ correct: 0, wrong: 0 });
    setMissedCards([]);
    setCompleted(false);
    setDragOffsetX(0);
  };

  // Màn hình tổng kết + Overview các câu chưa nhớ + Nút Ôn lại thẻ sai
  if (completed) {
    const total = safeCards.length || 1;
    const percentage = Math.round((stats.correct / total) * 100);
    const cheerText =
      percentage === 100
        ? 'Tuyệt đối 100%! Bạn đã thuộc làu toàn bộ các thẻ trong lượt này.'
        : percentage >= 80
        ? 'Xuất sắc! Bạn đã nắm rất vững nội dung bài học.'
        : percentage >= 50
        ? 'Khá tốt! Hãy xem lại các câu chưa nhớ bên dưới và ôn nhanh một lượt nữa.'
        : 'Đừng lo nhé! Xem kỹ phần tổng hợp đáp án bên dưới rồi bấm ôn lại các thẻ sai.';

    return (
      <div className="max-w-xl mx-auto space-y-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-7 border border-slate-200/80 dark:border-slate-800 shadow-xs text-center">
          <div className="w-14 h-14 sm:w-16 sm:h-16 bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-3.5">
            <Trophy className="w-7 h-7 sm:w-8 sm:h-8" />
          </div>
          <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 mb-1">
            {isRetryRound ? 'Hoàn Thành Ôn Lại Thẻ Sai!' : 'Hoàn Thành Ôn Luyện!'}
          </h3>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mb-5 leading-relaxed">
            {cheerText}
          </p>

          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 rounded-2xl p-4 sm:p-5 mb-4">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Độ chính xác lượt này
            </span>
            <div className="text-3xl sm:text-4xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">
              {stats.correct} / {total}
            </div>
            <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">
              Đạt {percentage}% điểm ghi nhớ • Tiến độ SRS đã được tự động lưu
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-5">
            <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-100 dark:border-emerald-800/50 rounded-xl p-3">
              <span className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold">Đã nhớ</span>
              <p className="text-2xl font-extrabold text-emerald-800 dark:text-emerald-200 mt-0.5">{stats.correct}</p>
            </div>
            <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-100 dark:border-rose-800/50 rounded-xl p-3">
              <span className="text-xs text-rose-700 dark:text-rose-300 font-semibold">Chưa nhớ / Sai</span>
              <p className="text-2xl font-extrabold text-rose-800 dark:text-rose-200 mt-0.5">{stats.wrong}</p>
            </div>
          </div>

          <div className="space-y-2.5">
            {missedCards.length > 0 && (
              <button
                onClick={handleRetryMissed}
                className="w-full py-3.5 px-4 bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-600 hover:to-rose-600 active:scale-[0.99] text-white font-bold text-sm rounded-xl transition shadow-md shadow-rose-500/20 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Flame className="w-4 h-4" />
                <span>Ôn lại ngay {missedCards.length} thẻ chưa nhớ</span>
              </button>
            )}

            <button
              onClick={handleRestartAll}
              className={`w-full py-3 px-4 font-semibold text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] ${
                missedCards.length > 0
                  ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Luyện Tập Lại Toàn Bộ ({cards.length} thẻ)</span>
            </button>
          </div>
        </div>

        {/* Overview chi tiết các thẻ chưa nhớ / làm sai kèm đáp án & gợi ý nguồn */}
        {missedCards.length > 0 && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-rose-200/80 dark:border-rose-900/50 shadow-xs space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Lightbulb className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  Tổng Hợp {missedCards.length} Câu Bạn Chưa Nhớ
                </h4>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                  Xem nhanh đáp án chuẩn & gợi ý trích nguồn trước khi ôn lại
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {missedCards.map((card, idx) => (
                <div
                  key={card.id || idx}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 space-y-2"
                >
                  <div className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-md bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <p className="text-[13.5px] sm:text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug break-words">
                      {card.front}
                    </p>
                  </div>

                  <div className="ml-7 p-2.5 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/45 border border-emerald-200/70 dark:border-emerald-800/50">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-0.5">
                      Đáp án đúng
                    </span>
                    <p className="text-xs sm:text-[13px] font-medium text-emerald-950 dark:text-emerald-100 leading-relaxed break-words">
                      {card.back}
                    </p>
                  </div>

                  {card.quote && (
                    <div className="ml-7 border-l-2 border-indigo-400 dark:border-indigo-500 pl-2.5 text-[11.5px] text-slate-600 dark:text-slate-300 italic leading-relaxed break-words">
                      Gợi ý từ tài liệu: "{card.quote}"
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!current) return null;

  const optionLabels = ['A', 'B', 'C', 'D'];
  const selectedIsCorrect = selectedOption !== null && options[selectedOption]?.isCorrect;
  const mastery = getMasteryBadge(srsProgress?.[String(current.id)]);
  const swipeRightStrength = studyMode === 'swipe' ? Math.max(0, Math.min(1, (dragOffsetX - 15) / 65)) : 0;
  const swipeLeftStrength = studyMode === 'swipe' ? Math.max(0, Math.min(1, (-dragOffsetX - 15) / 65)) : 0;

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {/* Thanh chuyển 2 chế độ học Flashcard */}
      <div className="flex items-center justify-between gap-2">
        <div className="grid grid-cols-2 gap-1 bg-slate-200/70 dark:bg-slate-800/90 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700/70 w-full">
          <button
            onClick={() => handleModeChange('quiz')}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              studyMode === 'quiz'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5 shrink-0" />
            <span>Chọn 4 đáp án</span>
          </button>
          <button
            onClick={() => handleModeChange('swipe')}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              studyMode === 'swipe'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>Tự nhớ & Vuốt</span>
          </button>
        </div>
      </div>

      {/* Nhãn thông báo nếu đang ở lượt ôn lại câu sai */}
      {isRetryRound && (
        <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/50 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>Đang ôn lại {safeCards.length} thẻ chưa nhớ</span>
          </span>
          <button
            onClick={handleRestartAll}
            className="text-[11px] underline hover:opacity-80 cursor-pointer shrink-0"
          >
            Về toàn bộ
          </button>
        </div>
      )}

      {/* Thanh tiến trình */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            Thẻ {currentIndex + 1} / {safeCards.length}
          </span>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="text-emerald-700 dark:text-emerald-300 font-semibold bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/25 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs">
              ✓ Nhớ: {stats.correct}
            </span>
            <span className="text-rose-600 dark:text-rose-300 font-semibold bg-rose-50 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-500/25 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs">
              ✗ Ôn lại: {stats.wrong}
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

      {/* Thẻ Flashcard 3D (hỗ trợ cả lật thẻ + kéo vuốt trái/phải ở chế độ Tự nhớ & Vuốt) */}
      <div
        className="w-full perspective-1000 cursor-pointer select-none relative"
        style={{
          touchAction: studyMode === 'swipe' ? 'pan-y' : 'manipulation',
          transform: studyMode === 'swipe' && dragOffsetX !== 0
            ? `translateX(${dragOffsetX}px) rotate(${dragOffsetX * 0.04}deg)`
            : undefined,
          transition: isDragging ? 'none' : 'transform 220ms ease-out'
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onClick={handleCardClick}
      >
        {/* Nhãn phản hồi trực quan khi kéo vuốt */}
        {swipeRightStrength > 0.05 && (
          <div
            style={{ opacity: swipeRightStrength }}
            className="pointer-events-none absolute top-3 left-3 z-20 px-3 py-1 rounded-lg border-2 border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-extrabold text-xs tracking-wider uppercase -rotate-6"
          >
            ✓ Đã nhớ
          </div>
        )}
        {swipeLeftStrength > 0.05 && (
          <div
            style={{ opacity: swipeLeftStrength }}
            className="pointer-events-none absolute top-3 right-3 z-20 px-3 py-1 rounded-lg border-2 border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300 font-extrabold text-xs tracking-wider uppercase rotate-6"
          >
            ↺ Chưa nhớ
          </div>
        )}

        <div
          className={`w-full grid duration-500 transform-style-3d ${
            isFlipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* Mặt trước (Câu hỏi / Thuật ngữ) */}
          <div
            className={`col-start-1 row-start-1 w-full ${
              studyMode === 'swipe' ? 'min-h-[236px] sm:min-h-[260px]' : 'min-h-[172px] sm:min-h-[196px]'
            } bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-indigo-100/90 dark:border-slate-800 ring-1 ring-indigo-50/80 dark:ring-slate-800/50 shadow-xs flex flex-col justify-between backface-hidden transition-colors duration-200 ${
              isFlipped ? 'pointer-events-none' : ''
            }`}
          >
            <div className="flex justify-between items-center gap-2 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-2">
              <span className="flex items-center gap-1.5 min-w-0">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Khái niệm / Câu hỏi</span>
                <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold normal-case tracking-normal shrink-0 ${mastery.cls}`}>
                  {mastery.label}
                </span>
              </span>
              <span className="text-slate-400 dark:text-slate-400 flex items-center gap-1 text-[11px] font-medium normal-case tracking-normal shrink-0">
                <RotateCw className="w-3 h-3" /> Chạm lật
              </span>
            </div>

            <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 text-center py-4 sm:py-6 px-1 sm:px-2 leading-relaxed break-words my-auto">
              {current.front}
            </div>

            <div className="text-[11px] sm:text-xs text-slate-400 dark:text-slate-400 text-center mt-1">
              {studyMode === 'swipe'
                ? 'Tự nhẩm đáp án rồi chạm thẻ để kiểm tra • Vuốt trái/phải để đánh giá'
                : isAnswered
                ? 'Chạm vào thẻ để lật xem đáp án gốc'
                : 'Chọn đáp án đúng bên dưới hoặc chạm để lật thẻ'}
            </div>
          </div>

          {/* Mặt sau (Đáp án gốc & Trích đoạn) */}
          <div
            className={`col-start-1 row-start-1 w-full ${
              studyMode === 'swipe' ? 'min-h-[236px] sm:min-h-[260px]' : 'min-h-[172px] sm:min-h-[196px]'
            } bg-indigo-50 dark:bg-slate-800/95 rounded-2xl p-4 sm:p-6 border-2 border-indigo-200 dark:border-indigo-500/40 shadow-xs flex flex-col justify-between backface-hidden rotate-y-180 transition-colors duration-200 ${
              !isFlipped ? 'pointer-events-none' : ''
            }`}
          >
            <div className="flex justify-between items-center gap-2 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300 mb-2">
              <span className="flex items-center gap-1.5">
                <span>Đáp án chính xác</span>
                <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold normal-case tracking-normal ${mastery.cls}`}>
                  {mastery.label}
                </span>
              </span>
              <span className="text-indigo-400 dark:text-indigo-300/80 flex items-center gap-1 text-[11px] font-medium normal-case tracking-normal shrink-0">
                <RotateCw className="w-3 h-3" /> Lật lại
              </span>
            </div>

            <div className="my-auto py-2">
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
              {studyMode === 'swipe'
                ? 'Vuốt trái nếu chưa nhớ • Vuốt phải nếu đã thuộc'
                : 'Chạm vào thẻ để lật lại mặt trước'}
            </div>
          </div>
        </div>
      </div>

      {/* CHẾ ĐỘ 2: TỰ NHỚ & VUỐT TRÁI/PHẢI */}
      {studyMode === 'swipe' && (
        <div className="space-y-2.5 pt-1">
          {!isFlipped && (
            <button
              onClick={() => setIsFlipped(true)}
              className="w-full py-2.5 px-4 rounded-xl border border-indigo-200 dark:border-indigo-500/35 bg-indigo-50/70 dark:bg-indigo-500/10 hover:bg-indigo-100/70 dark:hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-semibold text-xs sm:text-sm transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Lật xem đáp án</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => handleSwipeDecision(false)}
              className="py-3.5 px-3 rounded-xl border-2 border-rose-200 dark:border-rose-500/35 bg-rose-50/80 hover:bg-rose-100/80 dark:bg-rose-950/40 dark:hover:bg-rose-950/65 active:scale-[0.98] text-rose-700 dark:text-rose-300 font-bold text-xs sm:text-sm transition flex flex-col items-center justify-center gap-0.5 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>Chưa nhớ</span>
              </span>
              <span className="text-[10px] font-medium opacity-75">← Vuốt trái (Ôn lại)</span>
            </button>

            <button
              onClick={() => handleSwipeDecision(true)}
              className="py-3.5 px-3 rounded-xl border-2 border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/80 hover:bg-emerald-100/80 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/65 active:scale-[0.98] text-emerald-700 dark:text-emerald-300 font-bold text-xs sm:text-sm transition flex flex-col items-center justify-center gap-0.5 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Đã nhớ</span>
              </span>
              <span className="text-[10px] font-medium opacity-75">Vuốt phải →</span>
            </button>
          </div>
        </div>
      )}

      {/* CHẾ ĐỘ 1: CHỌN 4 ĐÁP ÁN */}
      {studyMode === 'quiz' && (
        <>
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
                  <span>Chưa đúng rồi — thẻ đã tự lật và lưu vào mục ôn lại cuối lượt.</span>
                </>
              )}
            </div>
          )}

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
        </>
      )}
    </div>
  );
}
