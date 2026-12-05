import React, { useState, useMemo } from 'react';
import {
  Calendar,
  History,
  CheckCircle2,
  Clock,
  AlertCircle,
  TrendingUp,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  Send
} from 'lucide-react';
import FlameMascot from './FlameMascot.jsx';
import { REPORT_PERIODS, TELEGRAM_BOT_URL } from '../mockData.js';

function formatShortDate(dateObj) {
  const d = String(dateObj.getDate()).padStart(2, '0');
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}`;
}

function formatDueRelative(dueIso, nowMs) {
  if (!dueIso) return null;
  const dueMs = new Date(dueIso).getTime();
  if (!Number.isFinite(dueMs)) return null;
  const diffMs = dueMs - nowMs;
  if (diffMs <= 0) return 'Đến hạn ngay';
  const mins = Math.ceil(diffMs / (60 * 1000));
  if (mins < 60) return `Đến hạn sau ${mins} phút`;
  const hours = Math.round(diffMs / (60 * 60 * 1000));
  if (hours < 24) return `Đến hạn sau ${hours} giờ`;
  const days = Math.round(diffMs / (24 * 60 * 60 * 1000));
  return `Đến hạn sau ${days} ngày`;
}

export default function ReportSection({
  lessons = [],
  srsProgress = {},
  streak = { current: 1, best: 1 },
  last7Days = [],
  mascotId = 'flame',
  onOpenStreakModal,
  onStudyLesson
}) {
  const [periodId, setPeriodId] = useState('7d');

  const reportData = useMemo(() => {
    const now = new Date();
    const nowMs = now.getTime();
    const selectedPeriod = REPORT_PERIODS.find((p) => p.id === periodId) || REPORT_PERIODS[0];

    let periodStartDate = null;
    if (selectedPeriod.days) {
      periodStartDate = new Date(nowMs - (selectedPeriod.days - 1) * 24 * 60 * 60 * 1000);
      periodStartDate.setHours(0, 0, 0, 0);
    } else {
      // Tìm ngày sớm nhất từ các bài học hoặc lịch sử ôn tập
      let earliestMs = nowMs - 29 * 24 * 60 * 60 * 1000;
      for (const l of lessons) {
        if (l.created_at) {
          const ms = new Date(l.created_at).getTime();
          if (Number.isFinite(ms) && ms < earliestMs) earliestMs = ms;
        }
      }
      periodStartDate = new Date(earliestMs);
      periodStartDate.setHours(0, 0, 0, 0);
    }

    const periodStartMs = selectedPeriod.days ? periodStartDate.getTime() : 0;
    const periodRangeLabel = `${formatShortDate(periodStartDate)} – ${formatShortDate(now)}`;

    // Gom toàn bộ thẻ từ tất cả bài học (tránh trùng id)
    const allCards = [];
    const seenCardIds = new Set();
    for (const lesson of lessons) {
      for (const card of lesson.flashcards || []) {
        const cid = String(card.id);
        if (!seenCardIds.has(cid)) {
          seenCardIds.add(cid);
          allCards.push({ ...card, lessonId: lesson.lesson_id, lessonTitle: lesson.title });
        }
      }
    }

    let reviewedCount = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let dueCount = 0;
    let masteredCards = 0;
    let learningCards = 0;
    let freshCards = 0;

    for (const card of allCards) {
      const p = srsProgress[String(card.id)];
      if (!p) {
        freshCards += 1;
        continue;
      }

      if (p.level === 'mastered') {
        masteredCards += 1;
      } else {
        learningCards += 1;
      }

      const dueIso = p.due_at || p.nextReviewAt;
      if (dueIso) {
        const dueMs = new Date(dueIso).getTime();
        if (Number.isFinite(dueMs) && dueMs <= nowMs) {
          dueCount += 1;
        }
      }

      if (Array.isArray(p.history) && p.history.length > 0) {
        for (const ev of p.history) {
          const evMs = ev?.at ? new Date(ev.at).getTime() : NaN;
          if (!periodStartMs || (Number.isFinite(evMs) && evMs >= periodStartMs && evMs <= nowMs + 60000)) {
            reviewedCount += 1;
            if (ev.ok) correctCount += 1;
            else wrongCount += 1;
          }
        }
      } else {
        const revIso = p.reviewed_at || p.lastReviewedAt;
        const revMs = revIso ? new Date(revIso).getTime() : nowMs;
        if (!periodStartMs || (Number.isFinite(revMs) && revMs >= periodStartMs)) {
          const c = Number(p.correctCount) || 0;
          const w = Number(p.wrong_count ?? p.wrongCount) || 0;
          reviewedCount += c + w;
          correctCount += c;
          wrongCount += w;
        }
      }
    }

    const accuracy = reviewedCount > 0 ? Math.round((correctCount / reviewedCount) * 100) : 0;
    const totalCards = allCards.length;
    const masteredPct = totalCards > 0 ? Math.round((masteredCards / totalCards) * 100) : 0;
    const rawLearningPct = totalCards > 0 ? Math.round((learningCards / totalCards) * 100) : 0;
    const learningPct = totalCards > 0 ? Math.min(rawLearningPct, Math.max(0, 100 - masteredPct)) : 0;
    const freshPct = totalCards > 0 ? Math.max(0, 100 - masteredPct - learningPct) : 0;

    // Xây dựng danh sách Cần xem lại & Đến hạn ôn (từ lessons + cards có needs_review / wrong_count / due_at)
    const reviewItems = [];

    for (const lesson of lessons) {
      const lCards = lesson.flashcards || [];
      if (lCards.length === 0) continue;

      const weakIds = [];
      const dueIds = [];
      let totalReviewsInLesson = 0;

      for (const c of lCards) {
        const p = srsProgress[String(c.id)];
        if (!p) continue;
        const w = Number(p.wrong_count ?? p.wrongCount) || 0;
        const cCount = Number(p.correctCount) || 0;
        totalReviewsInLesson += cCount + w;
        const dueIso = p.due_at || p.nextReviewAt;
        const isDue = dueIso && new Date(dueIso).getTime() <= nowMs;
        if (w >= 1 || p.needs_review) weakIds.push(String(c.id));
        if (isDue) dueIds.push(String(c.id));
      }

      if (lesson.needs_review || weakIds.length > 0 || dueIds.length > 0) {
        const focusIds = Array.from(new Set([...dueIds, ...weakIds]));
        const metaParts = [];
        if (weakIds.length > 0) metaParts.push(`${weakIds.length} câu hay sai`);
        if (dueIds.length > 0) metaParts.push(dueIds.length === 1 && weakIds.length > 0 ? 'Đến hạn ngay' : `${dueIds.length} thẻ đến hạn`);
        if (totalReviewsInLesson > 0 && metaParts.length < 2) {
          metaParts.push(`Đã ôn ${totalReviewsInLesson} lượt`);
        }
        if (metaParts.length === 0 && lesson.needs_review) {
          metaParts.push(`${lCards.length} thẻ cần đối chiếu`);
        }

        reviewItems.push({
          key: `lesson_${lesson.lesson_id}`,
          kind: 'lesson',
          lessonId: lesson.lesson_id,
          focusIds,
          title: lesson.title || 'Bài học cần ôn',
          meta: metaParts.join(' • '),
          isWeak: weakIds.length > 0 || Boolean(lesson.needs_review),
          isDue: dueIds.length > 0,
          priority: (dueIds.length > 0 ? 10 : 0) + weakIds.length * 3 + (lesson.needs_review ? 2 : 0)
        });
      }
    }

    // Thêm các thẻ riêng lẻ hay sai hoặc sắp/đã đến hạn để ôn đích danh từng thẻ
    for (const card of allCards) {
      const p = srsProgress[String(card.id)];
      if (!p) continue;
      const w = Number(p.wrong_count ?? p.wrongCount) || 0;
      const dueIso = p.due_at || p.nextReviewAt;
      const dueMs = dueIso ? new Date(dueIso).getTime() : Infinity;
      const isDueNow = dueMs <= nowMs;
      const isDueSoon = dueMs > nowMs && dueMs - nowMs <= 12 * 60 * 60 * 1000;

      if (w >= 2 || isDueNow || (w >= 1 && isDueSoon)) {
        const dueText = formatDueRelative(dueIso, nowMs);
        const parts = [];
        if (w > 0) parts.push(`Sai ${w} lần`);
        if (dueText) parts.push(dueText);

        reviewItems.push({
          key: `card_${card.id}`,
          kind: 'card',
          lessonId: card.lessonId,
          focusIds: [String(card.id)],
          title: card.front,
          meta: parts.join(' • ') || card.lessonTitle,
          isWeak: w >= 1,
          isDue: isDueNow,
          priority: (isDueNow ? 8 : 0) + w * 2
        });
      }
    }

    reviewItems.sort((a, b) => b.priority - a.priority);

    return {
      periodRangeLabel,
      reviewedCount,
      correctCount,
      wrongCount,
      accuracy,
      dueCount,
      totalCards,
      masteredCards,
      learningCards,
      freshCards,
      masteredPct,
      learningPct,
      freshPct,
      reviewItems: reviewItems.slice(0, 6)
    };
  }, [lessons, srsProgress, periodId]);

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {/* 1. Report Period Hero Summary Card */}
      <section className="bg-stitch-card dark:bg-[#1e293b] rounded-2xl p-4 sm:p-5 hairline-card">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-stitch-primary-fixed dark:bg-indigo-500/20 text-stitch-on-primary-fixed dark:text-indigo-300 text-[11px] font-bold tracking-wide uppercase whitespace-nowrap">
            BÁO CÁO ÔN TẬP
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stitch-low dark:bg-slate-800 text-stitch-muted dark:text-slate-300 text-[11px] font-semibold tabular-nums whitespace-nowrap">
            <Calendar className="w-3.5 h-3.5 shrink-0 text-stitch-primary dark:text-indigo-400" />
            <span>{reportData.periodRangeLabel}</span>
          </span>
        </div>

        {/* Quick Period Switcher */}
        <div className="flex items-center gap-1.5 mb-3 overflow-x-auto no-scrollbar">
          {REPORT_PERIODS.map((p) => {
            const active = periodId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodId(p.id)}
                className={`px-3 py-1 rounded-full text-[11.5px] transition-all active:scale-95 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-stitch-indigo text-white font-semibold shadow-2xs'
                    : 'bg-stitch-low dark:bg-slate-800 text-stitch-muted dark:text-slate-300 font-medium hover:bg-stitch-container dark:hover:bg-slate-700'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <h2 className="text-[20px] sm:text-[22px] font-bold text-stitch-ink dark:text-slate-100 tracking-tight mb-3.5">
          Tổng Quan Tiến Độ Học Tập
        </h2>

        {/* Streak Highlight Row + 7-Day Mini Calendar Strip */}
        <div className="bg-stitch-low dark:bg-slate-800/75 rounded-xl p-3.5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-stitch-tertiary-fixed dark:bg-amber-950/70 flex items-center justify-center shrink-0">
                <FlameMascot mascot={mascotId} streak={streak.current} className="w-8 h-8" />
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-stitch-ink dark:text-slate-100 leading-snug">
                  Chuỗi {streak.current} ngày liên tiếp
                </p>
                <p className="text-[12px] text-stitch-muted dark:text-slate-400 tabular-nums mt-0.5">
                  Kỷ lục: {streak.best} ngày
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenStreakModal}
              className="px-3 py-1.5 rounded-full bg-stitch-card dark:bg-[#1e293b] text-stitch-primary dark:text-indigo-300 text-[11px] font-semibold hairline-card hover:bg-stitch-primary-fixed dark:hover:bg-slate-700 transition-all active:scale-95 shrink-0 whitespace-nowrap cursor-pointer"
            >
              Đổi linh vật
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70">
            {last7Days.map((day) => (
              <div key={day.key} className="flex flex-col items-center gap-1">
                <span
                  className={`text-[10.5px] font-semibold ${
                    day.isToday
                      ? 'text-stitch-primary dark:text-indigo-400 font-bold'
                      : 'text-stitch-muted dark:text-slate-400'
                  }`}
                >
                  {day.label}
                </span>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold tabular-nums transition ${
                    day.isToday
                      ? 'bg-stitch-indigo text-white ring-2 ring-stitch-primary-fixed dark:ring-indigo-900'
                      : day.active
                      ? 'bg-stitch-tertiary-fixed dark:bg-amber-950/70 text-stitch-on-tertiary-fixed dark:text-amber-300'
                      : 'bg-stitch-card/80 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500 border border-slate-200/60 dark:border-slate-700/60'
                  }`}
                >
                  {day.active ? '🔥' : day.dayNum}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Four KPI Metric Cards (2x2 Grid) */}
      <section className="grid grid-cols-2 gap-3">
        {/* Card 1: reviewed_count */}
        <div className="bg-stitch-card dark:bg-[#1e293b] rounded-2xl p-4 hairline-card flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[12px] font-medium text-stitch-muted dark:text-slate-400">
              Lượt đã ôn
            </span>
            <History className="w-4 h-4 text-stitch-primary dark:text-indigo-400 shrink-0" />
          </div>
          <p className="text-[26px] sm:text-[28px] font-extrabold text-stitch-ink dark:text-slate-100 leading-tight tabular-nums">
            {reportData.reviewedCount}
          </p>
          <p className="text-[11.5px] text-stitch-muted dark:text-slate-400 mt-1 tabular-nums truncate">
            Trong kỳ {reportData.periodRangeLabel}
          </p>
        </div>

        {/* Card 2: Accuracy */}
        <div className="bg-stitch-card dark:bg-[#1e293b] rounded-2xl p-4 hairline-card flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[12px] font-medium text-stitch-muted dark:text-slate-400">
              Độ chính xác
            </span>
            <CheckCircle2 className="w-4 h-4 text-stitch-violet dark:text-violet-400 shrink-0" />
          </div>
          <p className="text-[26px] sm:text-[28px] font-extrabold text-stitch-primary dark:text-indigo-400 leading-tight tabular-nums">
            {reportData.accuracy}%
          </p>
          <p className="text-[11.5px] text-stitch-muted dark:text-slate-400 mt-1 tabular-nums">
            {reportData.correctCount} đúng / {reportData.wrongCount} sai
          </p>
        </div>

        {/* Card 3: due_at */}
        <div className="bg-stitch-card dark:bg-[#1e293b] rounded-2xl p-4 hairline-card flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[12px] font-medium text-stitch-muted dark:text-slate-400">
              Thẻ đến hạn ôn
            </span>
            <Clock className="w-4 h-4 text-[#684000] dark:text-amber-400 shrink-0" />
          </div>
          <p className="text-[26px] sm:text-[28px] font-extrabold text-stitch-ink dark:text-slate-100 leading-tight tabular-nums">
            {reportData.dueCount}
          </p>
          <p className="text-[11.5px] text-stitch-muted dark:text-slate-400 mt-1">
            {reportData.totalCards === 0
              ? 'Chưa có thẻ nào'
              : reportData.dueCount > 0
              ? 'Cần ôn trong hôm nay'
              : 'Đã hoàn thành hôm nay'}
          </p>
        </div>

        {/* Card 4: wrong_count */}
        <div className="bg-stitch-card dark:bg-[#1e293b] rounded-2xl p-4 hairline-card flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[12px] font-medium text-stitch-muted dark:text-slate-400">
              Số lần làm sai
            </span>
            <AlertCircle className="w-4 h-4 text-[#ba1a1a] dark:text-rose-400 shrink-0" />
          </div>
          <p className="text-[26px] sm:text-[28px] font-extrabold text-[#ba1a1a] dark:text-rose-400 leading-tight tabular-nums">
            {reportData.wrongCount}
          </p>
          <p className="text-[11.5px] text-stitch-muted dark:text-slate-400 mt-1">
            {reportData.totalCards === 0
              ? 'Chưa có dữ liệu ôn tập'
              : reportData.wrongCount > 0
              ? 'Cần củng cố thêm'
              : 'Kiến thức rất vững'}
          </p>
        </div>
      </section>

      {/* 3. Mastery Distribution Bar Card */}
      <section className="bg-stitch-card dark:bg-[#1e293b] rounded-2xl p-4 sm:p-5 hairline-card">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-[15.5px] sm:text-[16px] font-bold text-stitch-ink dark:text-slate-100">
            Phân bổ mức độ thuộc (SRS)
          </h3>
          <TrendingUp className="w-4 h-4 text-stitch-muted dark:text-slate-400 shrink-0" />
        </div>

        <div className="w-full h-3.5 rounded-full overflow-hidden flex gap-0.5 bg-stitch-low dark:bg-slate-800 mb-3">
          {reportData.masteredPct > 0 && (
            <div
              className="h-full bg-emerald-500 transition-all duration-300 first:rounded-l-full last:rounded-r-full"
              style={{ width: `${reportData.masteredPct}%` }}
            />
          )}
          {reportData.learningPct > 0 && (
            <div
              className="h-full bg-amber-500 transition-all duration-300 first:rounded-l-full last:rounded-r-full"
              style={{ width: `${reportData.learningPct}%` }}
            />
          )}
          {reportData.freshPct > 0 && (
            <div
              className="h-full bg-slate-300 dark:bg-slate-600 transition-all duration-300 first:rounded-l-full last:rounded-r-full"
              style={{ width: `${reportData.freshPct}%` }}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-medium tabular-nums">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
            <span className="text-stitch-ink dark:text-slate-200">
              Đã thuộc ({reportData.masteredPct}%)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
            <span className="text-stitch-ink dark:text-slate-200">
              Đang nhớ ({reportData.learningPct}%)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0" />
            <span className="text-stitch-muted dark:text-slate-400">
              Mới ({reportData.freshPct}%)
            </span>
          </div>
        </div>
      </section>

      {/* 4. Needs Review & Due Cards Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15.5px] sm:text-[16px] font-bold text-stitch-ink dark:text-slate-100">
            Cần xem lại &amp; Đến hạn ôn
          </h3>
          <span className="px-2.5 py-0.5 rounded-full bg-stitch-primary-fixed dark:bg-indigo-500/20 text-stitch-on-primary-fixed dark:text-indigo-300 text-[11px] font-bold tabular-nums">
            {reportData.reviewItems.length} mục
          </span>
        </div>

        {reportData.reviewItems.length > 0 ? (
          <div className="space-y-3">
            {reportData.reviewItems.map((item, idx) => {
              const isPrimaryFeatured = idx === 0;
              return (
                <article
                  key={item.key}
                  className={`bg-stitch-card dark:bg-[#1e293b] rounded-2xl p-4 hairline-card ${
                    isPrimaryFeatured
                      ? 'flex flex-col gap-3'
                      : 'flex items-center justify-between gap-3'
                  }`}
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.isWeak && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>Hay sai</span>
                        </span>
                      )}
                      {item.isDue && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[11px] font-semibold">
                          Đến hạn ngay
                        </span>
                      )}
                    </div>

                    <h4 className="text-[14px] font-bold text-stitch-ink dark:text-slate-100 leading-snug line-clamp-2 break-words">
                      {item.title}
                    </h4>
                    <p className="text-[12px] text-stitch-muted dark:text-slate-400 leading-snug">
                      {item.meta}
                    </p>
                  </div>

                  {isPrimaryFeatured ? (
                    <button
                      type="button"
                      onClick={() => onStudyLesson?.(item.lessonId, item.focusIds)}
                      className="w-full min-h-[44px] rounded-xl bg-stitch-indigo hover:bg-stitch-primary text-white text-[13.5px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer"
                    >
                      <span>{item.kind === 'card' ? 'Ôn thẻ ngay' : 'Ôn ngay'}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onStudyLesson?.(item.lessonId, item.focusIds)}
                      className="min-h-[42px] px-3.5 rounded-xl bg-stitch-primary-fixed dark:bg-indigo-500/20 text-stitch-on-primary-fixed dark:text-indigo-200 hover:bg-[#c3c0ff] dark:hover:bg-indigo-500/30 text-[12.5px] font-semibold transition-all active:scale-95 shrink-0 whitespace-nowrap cursor-pointer"
                    >
                      {item.kind === 'card' ? 'Ôn thẻ' : 'Ôn ngay'}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        ) : reportData.totalCards === 0 ? (
          <div className="bg-stitch-card dark:bg-[#1e293b] rounded-2xl p-5 hairline-card text-center space-y-2.5">
            <div className="w-11 h-11 rounded-full bg-stitch-primary-fixed dark:bg-indigo-500/20 text-stitch-primary dark:text-indigo-300 flex items-center justify-center mx-auto">
              <Send className="w-5 h-5" />
            </div>
            <h4 className="text-[14.5px] font-bold text-stitch-ink dark:text-slate-100">
              Chưa có dữ liệu ôn tập
            </h4>
            <p className="text-[12.5px] text-stitch-muted dark:text-slate-400 leading-relaxed">
              Hãy gửi tài liệu vào Bot Telegram để AI tạo Flashcard — tiến độ SRS và danh sách thẻ cần ôn sẽ tự động cập nhật tại đây.
            </p>
            <button
              type="button"
              onClick={() => {
                if (window.Telegram?.WebApp?.openTelegramLink) {
                  window.Telegram.WebApp.openTelegramLink(TELEGRAM_BOT_URL);
                } else {
                  window.open(TELEGRAM_BOT_URL, '_blank', 'noopener,noreferrer');
                }
              }}
              className="mt-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-stitch-indigo hover:bg-stitch-primary text-white text-xs font-semibold transition active:scale-95 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Mở Bot Telegram</span>
            </button>
          </div>
        ) : (
          <div className="bg-stitch-card dark:bg-[#1e293b] rounded-2xl p-5 hairline-card text-center space-y-2.5">
            <div className="w-11 h-11 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <Sparkles className="w-5 h-5" />
            </div>
            <h4 className="text-[14.5px] font-bold text-stitch-ink dark:text-slate-100">
              Tuyệt vời! Chưa có thẻ nào quá hạn hoặc làm sai nhiều lần
            </h4>
            <p className="text-[12.5px] text-stitch-muted dark:text-slate-400 leading-relaxed">
              Hãy tiếp tục luyện Flashcard mỗi ngày để duy trì chuỗi ngày học và nâng cấp linh vật nhé!
            </p>
            {lessons.length > 0 && (
              <button
                type="button"
                onClick={() => onStudyLesson?.(lessons[0]?.lesson_id || 'all', null)}
                className="mt-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-stitch-indigo hover:bg-stitch-primary text-white text-xs font-semibold transition active:scale-95 cursor-pointer"
              >
                <span>Luyện Flashcard ngay</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
