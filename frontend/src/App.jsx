import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Layers,
  Sparkles,
  Trash2,
  Sun,
  Moon,
  ArrowRight,
  AlertTriangle,
  X,
  Share2,
  Copy,
  Check,
  Users,
  Send
} from 'lucide-react';
import FlashcardSection from './components/FlashcardSection.jsx';
import UploadSection from './components/UploadSection.jsx';
import FlameMascot, { getFlameTier, MASCOT_OPTIONS, getMascotPillClass } from './components/FlameMascot.jsx';
import { MOCK_LESSONS } from './mockData.js';

const THEME_META = {
  light: {
    label: 'Sáng',
    nextLabel: 'Chuyển sang giao diện Tối dịu mắt',
    headerColor: '#ffffff',
    bgColor: '#f8fafc',
    Icon: Sun
  },
  dark: {
    label: 'Tối',
    nextLabel: 'Chuyển sang giao diện Sáng',
    headerColor: '#0f172a',
    bgColor: '#0f172a',
    Icon: Moon
  }
};

function getInitialTheme() {
  try {
    const saved = localStorage.getItem('study_theme');
    if (saved === 'light' || saved === 'dark') return saved;
    if (saved === 'black') return 'dark';
  } catch {
    // ignore
  }
  if (window.Telegram?.WebApp?.colorScheme === 'dark') return 'dark';
  if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

function computeLocalSrsNext(prev = {}, isCorrect, nowMs = Date.now()) {
  const prevStreak = Number(prev.streak) || 0;
  const prevCorrect = Number(prev.correctCount) || 0;
  const prevWrong = Number(prev.wrongCount) || 0;

  let streak = 0;
  let level = 'learning';
  let intervalMs = 4 * 60 * 60 * 1000;

  if (isCorrect) {
    streak = prevStreak + 1;
    if (streak === 1) {
      level = 'learning';
      intervalMs = 24 * 60 * 60 * 1000;
    } else if (streak === 2) {
      level = 'learning';
      intervalMs = 3 * 24 * 60 * 60 * 1000;
    } else {
      level = 'mastered';
      const days = Math.min(30, 7 * (2 ** (streak - 3)));
      intervalMs = days * 24 * 60 * 60 * 1000;
    }
  }

  return {
    level,
    streak,
    correctCount: prevCorrect + (isCorrect ? 1 : 0),
    wrongCount: prevWrong + (isCorrect ? 0 : 1),
    lastReviewedAt: new Date(nowMs).toISOString(),
    nextReviewAt: new Date(nowMs + intervalMs).toISOString()
  };
}

function loadLocalSrs(scopeKey) {
  try {
    const raw = localStorage.getItem(`study_srs_${scopeKey}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalSrs(scopeKey, progressMap) {
  try {
    localStorage.setItem(`study_srs_${scopeKey}`, JSON.stringify(progressMap));
  } catch {
    // ignore
  }
}

function getLocalDateKey(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDateKey(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return getLocalDateKey(dt);
}

function computeLocalDailyStreak(scopeKey) {
  const today = getLocalDateKey();
  const yesterday = shiftDateKey(today, -1);
  let prev = { current: 0, best: 0, lastActiveDate: null, history: [] };
  try {
    const raw = localStorage.getItem(`study_streak_${scopeKey}`);
    if (raw) prev = JSON.parse(raw) || prev;
  } catch {
    // ignore
  }

  let current = Number(prev.current) || 0;
  if (prev.lastActiveDate === today) {
    current = Math.max(1, current);
  } else if (prev.lastActiveDate === yesterday) {
    current = current + 1;
  } else {
    current = 1;
  }

  const best = Math.max(Number(prev.best) || 0, current);
  const historySet = new Set(Array.isArray(prev.history) ? prev.history : []);
  historySet.add(today);
  const next = {
    current,
    best,
    lastActiveDate: today,
    history: Array.from(historySet).sort().slice(-30)
  };
  try {
    localStorage.setItem(`study_streak_${scopeKey}`, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function buildLast7Days(history = []) {
  const today = getLocalDateKey();
  const set = new Set(Array.isArray(history) ? history : []);
  const dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const items = [];
  for (let i = -6; i <= 0; i++) {
    const key = shiftDateKey(today, i);
    const [y, m, d] = key.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    items.push({
      key,
      label: dayNames[dt.getDay()],
      dayNum: d,
      active: set.has(key),
      isToday: i === 0
    });
  }
  return items;
}

export default function App() {
  const [activeTab, setActiveTab] = useState('flashcards'); // 'flashcards' | 'summary' | 'upload'
  const [lessons, setLessons] = useState(MOCK_LESSONS);
  const [selectedLessonId, setSelectedLessonId] = useState(MOCK_LESSONS[0]?.lesson_id || 'all');
  const [srsProgress, setSrsProgress] = useState(() => loadLocalSrs('demo'));
  const [reviewStats, setReviewStats] = useState(null);
  const [userId, setUserId] = useState(null);
  const [studyToken, setStudyToken] = useState(null);
  const [isSharedMode, setIsSharedMode] = useState(false);
  const [sharedTitle, setSharedTitle] = useState('');
  const [shareCode, setShareCode] = useState(null);
  const [loading, setLoading] = useState(false);
  const [theme, setTheme] = useState(getInitialTheme);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [shareModal, setShareModal] = useState(null); // { shareUrl, title, cardCount }
  const [sharingLoading, setSharingLoading] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [streak, setStreak] = useState(() => computeLocalDailyStreak('global'));
  const [mascotId, setMascotId] = useState(() => {
    try {
      const saved = localStorage.getItem('study_mascot_id');
      if (saved && MASCOT_OPTIONS.some((m) => m.id === saved)) return saved;
    } catch {
      // ignore
    }
    return 'flame';
  });
  const [showStreakModal, setShowStreakModal] = useState(false);
  const [flameCelebrate, setFlameCelebrate] = useState(false);
  const [toast, setToast] = useState(null);

  const handleSelectMascot = (id) => {
    setMascotId(id);
    try {
      localStorage.setItem('study_mascot_id', id);
    } catch {
      // ignore
    }
  };

  const srsStorageKey = isSharedMode
    ? `share_${shareCode || 'public'}`
    : userId
    ? `user_${userId}`
    : 'demo';

  const buildAuthHeaders = (tokenOverride) => {
    const headers = {};
    const tgInitData = window.Telegram?.WebApp?.initData;
    if (tgInitData) {
      headers['X-Telegram-Init-Data'] = tgInitData;
    }
    const token = tokenOverride ?? studyToken ?? localStorage.getItem('study_user_token');
    if (token) {
      headers['X-Study-Token'] = token;
    }
    return headers;
  };

  // Áp dụng theme vào <html> và đồng bộ màu thanh Telegram WebApp
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('study_theme', theme);
    } catch {
      // ignore
    }

    const meta = THEME_META[theme] || THEME_META.light;
    const tg = window.Telegram?.WebApp;
    if (tg) {
      try {
        tg.setHeaderColor?.(meta.headerColor);
        tg.setBackgroundColor?.(meta.bgColor);
      } catch {
        // Older Telegram clients may not support hex colors
      }
    }
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  // Nạp dữ liệu: ưu tiên chế độ chia sẻ (?share=...), sau đó Telegram WebApp / ?user=...
  useEffect(() => {
    if (window.Telegram?.WebApp) {
      const tg = window.Telegram.WebApp;
      tg.ready();
      tg.expand();
    }

    const params = new URLSearchParams(window.location.search);
    const shareParam = params.get('share');
    if (shareParam) {
      setIsSharedMode(true);
      setShareCode(shareParam);
      setSrsProgress(loadLocalSrs(`share_${shareParam}`));
      fetchSharedData(shareParam);
      return;
    }

    const tgUserId = window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
    if (tgUserId) {
      const uid = String(tgUserId);
      setUserId(uid);
      fetchUserData(uid);
      return;
    }

    const u = params.get('user');
    const t = params.get('token');
    if (t) {
      localStorage.setItem('study_user_token', t);
      setStudyToken(t);
    }

    if (u) {
      localStorage.setItem('study_user_id', u);
      setUserId(u);
      fetchUserData(u, t);
    } else {
      const savedUser = localStorage.getItem('study_user_id');
      const savedToken = localStorage.getItem('study_user_token');
      if (savedToken) setStudyToken(savedToken);
      if (savedUser) {
        setUserId(savedUser);
        fetchUserData(savedUser, savedToken);
      } else {
        fetchUserData('latest', savedToken);
      }
    }
  }, []);

  const applyLoadedLessons = (loadedLessons) => {
    if (!Array.isArray(loadedLessons) || loadedLessons.length === 0) return;
    setLessons(loadedLessons);
    // Mặc định chọn bài mới nhất để tránh trộn lẫn nhiều môn học
    const latestLesson = loadedLessons[loadedLessons.length - 1];
    setSelectedLessonId(latestLesson?.lesson_id || 'all');
  };

  const fetchSharedData = async (code) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/share/${encodeURIComponent(code)}`);
      if (res.ok) {
        const data = await res.json();
        setSharedTitle(data.title || 'Bộ Học Liệu Chia Sẻ');
        if (Array.isArray(data.lessons) && data.lessons.length > 0) {
          applyLoadedLessons(data.lessons);
        } else if (data.flashcards?.length > 0) {
          applyLoadedLessons([
            {
              lesson_id: `shared_${code}`,
              title: data.title || 'Bộ Học Liệu Chia Sẻ',
              summary: [],
              flashcards: data.flashcards,
              mcqs: data.mcqs || []
            }
          ]);
        }
      } else {
        setToast({
          type: 'error',
          text: 'Link chia sẻ không tồn tại hoặc đã bị gỡ.'
        });
      }
    } catch (err) {
      console.warn('Lỗi tải link chia sẻ:', err);
      setToast({ type: 'error', text: 'Không thể kết nối máy chủ để mở link chia sẻ.' });
    } finally {
      setLoading(false);
    }
  };

  const fetchUserData = async (uId, tokenOverride) => {
    setLoading(true);
    try {
      const endpoint = uId === 'latest'
        ? '/api/study/latest'
        : `/api/study/${encodeURIComponent(uId)}`;

      const res = await fetch(endpoint, {
        headers: buildAuthHeaders(tokenOverride)
      });
      if (res.ok) {
        const data = await res.json();
        if (data.userId) {
          setUserId(data.userId);
          localStorage.setItem('study_user_id', data.userId);
        }
        if (data.srsProgress && typeof data.srsProgress === 'object') {
          const merged = { ...loadLocalSrs(`user_${data.userId || uId}`), ...data.srsProgress };
          setSrsProgress(merged);
          saveLocalSrs(`user_${data.userId || uId}`, merged);
        }
        // Đồng bộ điểm danh chuỗi ngày học (Daily Streak) với backend
        const resolvedUid = data.userId || uId;
        if (resolvedUid && resolvedUid !== 'latest') {
          fetch(`/api/study/${encodeURIComponent(resolvedUid)}/checkin`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...buildAuthHeaders(tokenOverride)
            },
            body: JSON.stringify({ dateKey: getLocalDateKey() })
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((checkinData) => {
              if (checkinData?.streak) {
                setStreak(checkinData.streak);
                try {
                  localStorage.setItem('study_streak_global', JSON.stringify(checkinData.streak));
                } catch {
                  // ignore
                }
              }
            })
            .catch(() => {});
        }
        if (Array.isArray(data.lessons) && data.lessons.length > 0) {
          applyLoadedLessons(data.lessons);
        } else if (data.flashcards?.length > 0) {
          applyLoadedLessons([
            {
              lesson_id: `user_${data.userId || uId}`,
              title: 'Bộ Học Liệu Cá Nhân',
              summary: [],
              flashcards: data.flashcards,
              mcqs: data.mcqs || []
            }
          ]);
        }
      } else if (res.status === 401 || res.status === 403) {
        setToast({
          type: 'info',
          text: 'Vui lòng mở Mini App từ Telegram hoặc dùng đúng link bot đã gửi.'
        });
      }
    } catch (err) {
      console.warn('Không thể kết nối StudyBackend, dùng dữ liệu demo:', err);
    } finally {
      setLoading(false);
    }
  };

  // Dữ liệu đang học theo bài được chọn (hoặc tất cả bài)
  const activeDeck = useMemo(() => {
    if (!Array.isArray(lessons) || lessons.length === 0) {
      return {
        id: 'empty',
        title: 'Chưa có bài học',
        summary: [],
        flashcards: [],
        mcqs: [],
        isSingleLesson: false
      };
    }

    if (selectedLessonId !== 'all') {
      const found = lessons.find((l) => String(l.lesson_id) === String(selectedLessonId));
      if (found) {
        return {
          id: String(found.lesson_id),
          title: found.title || 'Bài học',
          summary: found.summary || [],
          flashcards: found.flashcards || [],
          mcqs: found.mcqs || [],
          isSingleLesson: true
        };
      }
    }

    return {
      id: 'all',
      title: isSharedMode && sharedTitle
        ? sharedTitle
        : lessons.length > 1
        ? `Tất Cả Bài Học (${lessons.length} bài)`
        : (lessons[0]?.title || 'Bộ Học Liệu'),
      summary: lessons.flatMap((l) => l.summary || []),
      flashcards: lessons.flatMap((l) => l.flashcards || []),
      mcqs: lessons.flatMap((l) => l.mcqs || []),
      isSingleLesson: false
    };
  }, [lessons, selectedLessonId, isSharedMode, sharedTitle]);

  // Thống kê mức độ thuộc SRS của bộ thẻ đang chọn
  const srsSummary = useMemo(() => {
    let mastered = 0;
    let learning = 0;
    let fresh = 0;
    let due = 0;
    const now = Date.now();

    for (const card of activeDeck.flashcards) {
      const p = srsProgress[String(card.id)];
      if (!p) {
        fresh += 1;
      } else if (p.level === 'mastered') {
        mastered += 1;
      } else {
        learning += 1;
      }
      if (p?.nextReviewAt && new Date(p.nextReviewAt).getTime() <= now) {
        due += 1;
      }
    }
    return { mastered, learning, fresh, due };
  }, [activeDeck.flashcards, srsProgress]);

  // Ghi nhận kết quả từng thẻ vào SRS (local ngay lập tức + đồng bộ backend cho chủ sở hữu)
  const handleCardReview = async (cardId, isCorrect) => {
    if (isCorrect) {
      setFlameCelebrate(true);
      setTimeout(() => setFlameCelebrate(false), 600);
    }
    const cKey = String(cardId);
    setSrsProgress((prev) => {
      const nextState = computeLocalSrsNext(prev[cKey], isCorrect);
      const updated = { ...prev, [cKey]: nextState };
      saveLocalSrs(srsStorageKey, updated);
      return updated;
    });

    if (!isSharedMode && userId) {
      try {
        const res = await fetch(`/api/study/${encodeURIComponent(userId)}/progress`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...buildAuthHeaders()
          },
          body: JSON.stringify({ cardId: cKey, isCorrect })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.srsProgress) {
            setSrsProgress(data.srsProgress);
            saveLocalSrs(srsStorageKey, data.srsProgress);
          }
        }
      } catch {
        // Đã lưu cục bộ, bỏ qua lỗi mạng tạm thời
      }
    }
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const handleUploadSuccess = (data) => {
    if (data && data.flashcards) {
      applyLoadedLessons([data]);
    } else {
      applyLoadedLessons(MOCK_LESSONS);
    }
    setActiveTab('flashcards');
  };

  // Tạo link chia sẻ chế độ chỉ-xem
  const handleCreateShare = async () => {
    if (isSharedMode) {
      setShareModal({
        shareUrl: window.location.href,
        title: activeDeck.title,
        cardCount: activeDeck.flashcards.length,
        isDemo: false
      });
      setCopiedShare(false);
      return;
    }

    if (!userId) {
      setShareModal({
        shareUrl: window.location.href,
        title: activeDeck.title,
        cardCount: activeDeck.flashcards.length,
        isDemo: true
      });
      setCopiedShare(false);
      return;
    }

    setSharingLoading(true);
    try {
      const scope = activeDeck.isSingleLesson ? activeDeck.id : 'all';
      const res = await fetch(`/api/study/${encodeURIComponent(userId)}/share`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAuthHeaders()
        },
        body: JSON.stringify({ lessonId: scope })
      });

      if (res.ok) {
        const data = await res.json();
        setShareModal({
          shareUrl: data.shareUrl,
          title: data.title,
          cardCount: data.cardCount,
          isDemo: false
        });
        setCopiedShare(false);
      } else {
        // Dự phòng khi đang mở bản xem trước không có Backend hoặc dữ liệu Demo
        setShareModal({
          shareUrl: window.location.href,
          title: activeDeck.title,
          cardCount: activeDeck.flashcards.length,
          isDemo: true
        });
        setCopiedShare(false);
      }
    } catch {
      setShareModal({
        shareUrl: window.location.href,
        title: activeDeck.title,
        cardCount: activeDeck.flashcards.length,
        isDemo: true
      });
      setCopiedShare(false);
    } finally {
      setSharingLoading(false);
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareModal?.shareUrl) return;
    const textToCopy = shareModal.shareUrl;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(textToCopy);
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 2500);
        return;
      }
    } catch {
      // fallback bên dưới
    }

    try {
      const ta = document.createElement('textarea');
      ta.value = textToCopy;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    } catch {
      setToast({ type: 'info', text: 'Hãy giữ chọn và sao chép đường link trong khung.' });
    }
  };

  const handleShareToTelegram = () => {
    if (!shareModal?.shareUrl) return;
    const shareText = `Cùng ôn tập "${shareModal.title}" (${shareModal.cardCount} thẻ Flashcard) nhé!`;
    const tgShareUrl = `https://t.me/share/url?url=${encodeURIComponent(shareModal.shareUrl)}&text=${encodeURIComponent(shareText)}`;
    if (window.Telegram?.WebApp?.openTelegramLink) {
      window.Telegram.WebApp.openTelegramLink(tgShareUrl);
    } else {
      window.open(tgShareUrl, '_blank', 'noopener,noreferrer');
    }
  };

  // Xóa riêng bài đang chọn
  const confirmDeleteSingleLesson = async () => {
    setShowDeleteConfirm(false);
    if (!activeDeck.isSingleLesson) return;

    if (!userId) {
      const remaining = lessons.filter((l) => String(l.lesson_id) !== activeDeck.id);
      if (remaining.length > 0) {
        setLessons(remaining);
        setSelectedLessonId(remaining[remaining.length - 1].lesson_id);
      } else {
        setLessons(MOCK_LESSONS);
        setSelectedLessonId(MOCK_LESSONS[0].lesson_id);
      }
      setToast({ type: 'success', text: 'Đã xóa bài học khỏi bản xem trước Demo.' });
      return;
    }

    try {
      const res = await fetch(
        `/api/study/${encodeURIComponent(userId)}/lessons/${encodeURIComponent(activeDeck.id)}`,
        {
          method: 'DELETE',
          headers: buildAuthHeaders()
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.lessons) && data.lessons.length > 0) {
          setLessons(data.lessons);
          setSelectedLessonId(data.lessons[data.lessons.length - 1].lesson_id);
        } else {
          setLessons(MOCK_LESSONS);
          setSelectedLessonId(MOCK_LESSONS[0].lesson_id);
        }
        if (data.srsProgress) {
          setSrsProgress(data.srsProgress);
          saveLocalSrs(srsStorageKey, data.srsProgress);
        }
        setReviewStats(null);
        setToast({ type: 'success', text: 'Đã xóa riêng bài học đã chọn.' });
      } else if (res.status === 401 || res.status === 403) {
        setToast({ type: 'error', text: 'Không có quyền xóa. Hãy mở Mini App trực tiếp từ Telegram.' });
      } else {
        setToast({ type: 'error', text: 'Không thể xóa bài học này.' });
      }
    } catch (e) {
      setToast({ type: 'error', text: 'Lỗi kết nối khi xóa: ' + e.message });
    }
  };

  // Xóa toàn bộ dữ liệu của user
  const confirmDeleteAll = async () => {
    setShowDeleteConfirm(false);
    if (!userId) {
      setToast({
        type: 'info',
        text: 'Chế độ Demo không có dữ liệu máy chủ để xóa.'
      });
      return;
    }
    try {
      const res = await fetch(`/api/study/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: buildAuthHeaders()
      });
      if (res.ok) {
        setLessons(MOCK_LESSONS);
        setSelectedLessonId(MOCK_LESSONS[0].lesson_id);
        setSrsProgress({});
        setReviewStats(null);
        setToast({ type: 'success', text: 'Đã xóa toàn bộ học liệu của bạn.' });
      } else if (res.status === 401 || res.status === 403) {
        setToast({ type: 'error', text: 'Không có quyền xóa. Hãy mở Mini App trực tiếp từ Telegram hoặc dùng lệnh /xoa.' });
      } else {
        setToast({ type: 'error', text: 'Không thể xóa dữ liệu lúc này.' });
      }
    } catch (e) {
      setToast({ type: 'error', text: 'Lỗi kết nối khi xóa: ' + e.message });
    }
  };

  const flashcardCount = activeDeck.flashcards.length;
  const summaryCount = activeDeck.summary.length;
  const currentThemeMeta = THEME_META[theme] || THEME_META.light;
  const ThemeIcon = currentThemeMeta.Icon;
  const flameTier = getFlameTier(streak.current);
  const activeMascotMeta = MASCOT_OPTIONS.find((m) => m.id === mascotId) || MASCOT_OPTIONS[0];
  const mascotPillCls = getMascotPillClass(mascotId, streak.current);
  const last7Days = useMemo(() => buildLast7Days(streak.history), [streak.history]);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* Header */}
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/90 sticky top-0 z-20 transition-colors duration-200">
        <div className="max-w-4xl mx-auto px-3.5 sm:px-5 py-2.5 sm:py-3">
          <div className="flex items-center justify-between gap-2">
            {/* Brand */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-indigo-500/20">
                <Sparkles className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-[15px] sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-tight tracking-tight truncate">
                  StudyAI Portal
                </h1>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium leading-tight truncate mt-0.5">
                  Học Tập & Ôn Thi Gemini AI
                </p>
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Desktop Navigation (2 Tabs) */}
              <nav className="hidden md:flex items-center gap-1 bg-slate-100 dark:bg-slate-800/90 p-1 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                <button
                  onClick={() => setActiveTab('flashcards')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    activeTab === 'flashcards'
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Flashcard</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] leading-none font-bold bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300">
                    {flashcardCount}
                  </span>
                </button>
                <button
                  onClick={() => setActiveTab('summary')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    activeTab === 'summary'
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Tóm Tắt</span>
                  {summaryCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] leading-none font-bold bg-slate-200/80 dark:bg-slate-600/70 text-slate-600 dark:text-slate-200">
                      {summaryCount}
                    </span>
                  )}
                </button>
              </nav>

              {/* Linh vật động + Chuỗi ngày học liên tiếp (nằm bên trái nút Sáng/Tối) */}
              <button
                onClick={() => setShowStreakModal(true)}
                title={`Chuỗi ${streak.current} ngày liên tiếp • ${activeMascotMeta.fullName}`}
                aria-label={`Chuỗi học tập ${streak.current} ngày liên tiếp`}
                className={`px-2 py-1 rounded-xl text-xs font-extrabold tabular-nums flex items-center gap-1 transition active:scale-95 cursor-pointer border ${mascotPillCls}`}
              >
                <FlameMascot
                  mascot={mascotId}
                  streak={streak.current}
                  className="w-5 h-5"
                  celebrate={flameCelebrate}
                />
                <span>{streak.current}</span>
              </button>

              {/* Theme Switcher Button (Sáng / Tối) */}
              <button
                onClick={handleToggleTheme}
                title={currentThemeMeta.nextLabel}
                aria-label={currentThemeMeta.nextLabel}
                className="px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 cursor-pointer bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700/80"
              >
                <ThemeIcon className="w-3.5 h-3.5 text-amber-500 dark:text-indigo-400 shrink-0" />
                <span>{currentThemeMeta.label}</span>
              </button>

              {/* Delete Action (ẩn hoàn toàn trong chế độ Chia sẻ chỉ-xem) */}
              {!isSharedMode && userId && (
                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  title="Xóa bài học hoặc xóa toàn bộ học liệu"
                  aria-label="Xóa học liệu"
                  className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 border border-rose-200/70 dark:border-rose-500/25 transition active:scale-95 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Xóa</span>
                </button>
              )}
            </div>
          </div>

          {/* Mobile Segmented Tab Bar (2 Spacious Tabs) */}
          <nav className="md:hidden mt-2.5 grid grid-cols-2 gap-1.5 bg-slate-100/90 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
            <button
              onClick={() => setActiveTab('flashcards')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                activeTab === 'flashcards'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs ring-1 ring-slate-200/70 dark:ring-slate-600/60'
                  : 'text-slate-600 dark:text-slate-400 active:bg-white/60 dark:active:bg-slate-700/50'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Flashcard</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none font-bold shrink-0 ${
                  activeTab === 'flashcards'
                    ? 'bg-indigo-50 dark:bg-indigo-500/25 text-indigo-600 dark:text-indigo-300'
                    : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {flashcardCount}
              </span>
            </button>
            <button
              onClick={() => setActiveTab('summary')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                activeTab === 'summary'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs ring-1 ring-slate-200/70 dark:ring-slate-600/60'
                  : 'text-slate-600 dark:text-slate-400 active:bg-white/60 dark:active:bg-slate-700/50'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Tóm tắt</span>
              {summaryCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none font-bold shrink-0 ${
                    activeTab === 'summary'
                      ? 'bg-indigo-50 dark:bg-indigo-500/25 text-indigo-600 dark:text-indigo-300'
                      : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {summaryCount}
                </span>
              )}
            </button>
          </nav>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-4xl mx-auto px-3.5 sm:px-5 py-4 sm:py-7 flex-1 w-full">
        {toast && (
          <div
            className={`mb-4 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 border ${
              toast.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                : toast.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                : 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300'
            }`}
          >
            <span>{toast.text}</span>
            <button onClick={() => setToast(null)} className="opacity-70 hover:opacity-100 p-0.5 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {loading && (
          <div className="p-3 mb-4 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 text-xs font-medium rounded-xl text-center">
            Đang tải dữ liệu học tập...
          </div>
        )}

        {/* Banner tiêu đề bài giảng + Bộ chọn từng bài + Nút Chia sẻ */}
        <div className="relative overflow-hidden bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-900 dark:from-indigo-950 dark:via-slate-900 dark:to-slate-900 text-white rounded-2xl p-4 sm:p-6 mb-5 sm:mb-7 shadow-md shadow-indigo-950/10 dark:shadow-none border border-indigo-800/40 dark:border-slate-800">
          <div className="pointer-events-none absolute -top-14 -right-14 w-40 h-40 rounded-full bg-indigo-500/20 blur-2xl" />

          <div className="relative space-y-3">
            {/* Hàng trên: Badge + Nút Chia sẻ lớp học */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                {isSharedMode ? (
                  <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-200 bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-0.5 rounded-full">
                    <Users className="w-3 h-3 shrink-0" />
                    <span>Bộ thẻ chia sẻ • Chỉ ôn tập</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-indigo-200 bg-white/10 border border-white/10 px-2.5 py-0.5 rounded-full">
                    Chủ đề đang học
                  </span>
                )}
              </div>

              {flashcardCount > 0 && (
                <button
                  onClick={handleCreateShare}
                  disabled={sharingLoading}
                  className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold bg-white/12 hover:bg-white/20 active:scale-95 text-indigo-100 border border-white/15 transition cursor-pointer disabled:opacity-60"
                  title="Tạo link chia sẻ chế độ chỉ-xem"
                >
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{sharingLoading ? 'Đang tạo...' : 'Chia sẻ'}</span>
                </button>
              )}
            </div>

            {/* Tiêu đề bài đang học */}
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-2.5">
              <div className="min-w-0">
                <h2 className="text-[17px] sm:text-2xl font-bold sm:font-extrabold text-white leading-snug tracking-tight break-words">
                  {activeDeck.title}
                </h2>
                {/* Thống kê SRS nhỏ gọn */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-indigo-200/90 mt-2">
                  <span>{flashcardCount} thẻ</span>
                  <span className="opacity-50">•</span>
                  <span className="text-emerald-300 font-medium">Đã thuộc: {srsSummary.mastered}</span>
                  <span className="text-amber-300 font-medium">Đang nhớ: {srsSummary.learning}</span>
                  <span className="text-slate-300">Mới: {srsSummary.fresh}</span>
                  {srsSummary.due > 0 && (
                    <span className="bg-amber-400/20 text-amber-200 border border-amber-300/30 px-2 py-0.5 rounded-full font-semibold">
                      ⏰ {srsSummary.due} thẻ đến hạn
                    </span>
                  )}
                </div>
              </div>

              {reviewStats && (
                <div className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-xl px-3 py-1.5 text-xs shrink-0 self-start sm:self-end">
                  <span className="text-indigo-200/90 text-[10px]">Lượt vừa qua:</span>
                  <p className="font-bold text-emerald-300 text-xs">
                    {reviewStats.known}/{reviewStats.total} ({Math.round((reviewStats.known / reviewStats.total) * 100)}%)
                  </p>
                </div>
              )}
            </div>

            {/* Bộ chọn từng bài học riêng biệt (chỉ hiện khi có từ 2 bài trở lên) */}
            {lessons.length > 1 && (
              <div className="pt-2 border-t border-white/10">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-semibold text-indigo-200/85">
                    Chọn bài ôn tập ({lessons.length} bài):
                  </span>
                  {!isSharedMode && activeDeck.isSingleLesson && (
                    <button
                      onClick={() => setShowDeleteConfirm(true)}
                      className="text-[11px] text-rose-300 hover:text-rose-200 font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Xóa bài này</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-0.5 px-0.5">
                  <button
                    onClick={() => {
                      setSelectedLessonId('all');
                      setReviewStats(null);
                    }}
                    className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer border ${
                      selectedLessonId === 'all'
                        ? 'bg-white text-indigo-950 border-white shadow-xs'
                        : 'bg-white/10 hover:bg-white/15 text-indigo-100 border-white/10'
                    }`}
                  >
                    Tất cả ({lessons.reduce((sum, l) => sum + (l.flashcards?.length || 0), 0)})
                  </button>
                  {lessons.map((l, idx) => {
                    const isSelected = String(selectedLessonId) === String(l.lesson_id);
                    const shortName = l.title && l.title.length > 26
                      ? `${l.title.slice(0, 26)}…`
                      : (l.title || `Bài ${idx + 1}`);
                    return (
                      <button
                        key={l.lesson_id || idx}
                        onClick={() => {
                          setSelectedLessonId(l.lesson_id);
                          setReviewStats(null);
                        }}
                        title={l.title}
                        className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer border max-w-[210px] truncate ${
                          isSelected
                            ? 'bg-white text-indigo-950 border-white shadow-xs'
                            : 'bg-white/10 hover:bg-white/15 text-indigo-100 border-white/10'
                        }`}
                      >
                        {idx + 1}. {shortName} ({l.flashcards?.length || 0})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Nội dung theo Tab */}
        {activeTab === 'upload' && (
          <UploadSection onUploadSuccess={handleUploadSuccess} />
        )}

        {activeTab === 'flashcards' && (
          <FlashcardSection
            key={activeDeck.id}
            cards={activeDeck.flashcards}
            mcqs={activeDeck.mcqs}
            srsProgress={srsProgress}
            onCardReview={handleCardReview}
            onReviewFinish={(st) => setReviewStats(st)}
          />
        )}

        {activeTab === 'summary' && (
          <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 md:p-7 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 pb-1">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  Tóm Tắt Cốt Lõi Bài Giảng
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                  Đọc nhanh ý chính trước khi luyện Flashcard
                </p>
              </div>
            </div>

            {activeDeck.summary.length > 0 ? (
              <div className="space-y-3">
                {activeDeck.summary.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 sm:p-4 bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 rounded-xl space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="w-5.5 h-5.5 rounded-md bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <p className="text-slate-800 dark:text-slate-100 font-medium text-[13.5px] sm:text-sm leading-relaxed">
                        {item.text}
                      </p>
                    </div>
                    {item.quote && (
                      <div className="ml-8 border-l-2 border-indigo-400 dark:border-indigo-500 pl-3 text-xs text-slate-500 dark:text-slate-400 italic leading-relaxed">
                        "{item.quote}"
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-6">
                Chưa có nội dung tóm tắt cho bài học này.
              </p>
            )}

            {flashcardCount > 0 && (
              <div className="pt-2">
                <button
                  onClick={() => setActiveTab('flashcards')}
                  className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white font-semibold text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <span>Bắt đầu ôn {flashcardCount} thẻ Flashcard</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800/90 bg-white/80 dark:bg-slate-900/70 py-3.5 px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] text-center text-[11px] sm:text-xs text-slate-400 dark:text-slate-500 transition-colors duration-200">
        Trợ Lý Học Tập Telegram Bot & Google Gemini AI
      </footer>

      {/* Modal Chuỗi Ngày Học & Chọn Linh Vật Đồng Hành */}
      {showStreakModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowStreakModal(false)}
        >
          <div
            className="w-full max-w-sm max-h-[90vh] overflow-y-auto no-scrollbar bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${mascotPillCls}`}>
                  Cấp {flameTier.level} • {flameTier.name}
                </span>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-50 mt-1.5">
                  Chuỗi Ngày Học Tập
                </h3>
              </div>
              <button
                onClick={() => setShowStreakModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Trung tâm Linh vật lớn đang hoạt ảnh + số ngày */}
            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 rounded-2xl p-3.5 flex items-center gap-3.5">
              <FlameMascot mascot={mascotId} streak={streak.current} className="w-16 h-16" />
              <div className="min-w-0">
                <div className="text-3xl font-extrabold text-slate-900 dark:text-white leading-none tabular-nums">
                  {streak.current} <span className="text-sm font-bold text-slate-500 dark:text-slate-400">ngày</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Kỷ lục cao nhất: <b className="text-slate-800 dark:text-slate-200">{streak.best} ngày</b>
                </p>
                {flameTier.nextTarget ? (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-1">
                    Còn {Math.max(1, flameTier.nextTarget - streak.current)} ngày lên {flameTier.nextName}
                  </p>
                ) : (
                  <p className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold mt-1">
                    Bạn đã đạt cấp tối thượng!
                  </p>
                )}
              </div>
            </div>

            {/* Lịch 7 ngày gần nhất */}
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                7 ngày gần nhất
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {last7Days.map((day) => (
                  <div
                    key={day.key}
                    className={`flex flex-col items-center py-2 px-1 rounded-xl border text-center ${
                      day.active
                        ? `${mascotPillCls} font-bold`
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-400 dark:text-slate-500'
                    } ${day.isToday ? 'ring-2 ring-indigo-500/40' : ''}`}
                  >
                    <span className="text-[10px] font-semibold">{day.label}</span>
                    <span className="mt-1 text-xs leading-none">
                      {day.active ? '🔥' : day.dayNum}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Mục nhỏ chọn Linh vật đồng hành */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Linh vật đồng hành
                </span>
                <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                  {activeMascotMeta.fullName}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {MASCOT_OPTIONS.map((item) => {
                  const isSelected = mascotId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectMascot(item.id)}
                      className={`flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-xl border transition active:scale-95 cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50/90 dark:bg-indigo-500/15 border-indigo-500 ring-2 ring-indigo-500/25 text-indigo-700 dark:text-indigo-300'
                          : 'bg-slate-50/80 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/70 hover:border-indigo-400/60 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <FlameMascot mascot={item.id} streak={streak.current} className="w-8 h-8" />
                      <span className="text-[11px] font-semibold leading-none truncate max-w-full">
                        {item.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => setShowStreakModal(false)}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs sm:text-sm rounded-xl transition cursor-pointer"
            >
              Tiếp tục giữ lửa hôm nay!
            </button>
          </div>
        </div>
      )}

      {/* Modal Chia Sẻ Bộ Thẻ */}
      {shareModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShareModal(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                    Chia sẻ bộ thẻ
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {shareModal.title} ({shareModal.cardCount} thẻ)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShareModal(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5">
              <input
                type="text"
                readOnly
                value={shareModal.shareUrl}
                onFocus={(e) => e.target.select()}
                className="w-full bg-transparent text-xs text-slate-700 dark:text-slate-200 font-mono focus:outline-none"
              />
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {shareModal.isDemo
                ? 'Đang ở chế độ xem trước (chưa kết nối Backend có bài học thật). Khi chạy qua start-bot.bat và gửi tài liệu vào Telegram Bot, hệ thống sẽ tự sinh link chỉ-xem riêng (?share=...) cho bài học của bạn.'
                : 'Link ở chế độ chỉ xem & ôn tập. Bạn bè có thể ôn thoải mái mà không thể chỉnh sửa hay xóa dữ liệu gốc của bạn.'}
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCopyShareUrl}
                className="py-2.5 px-3 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedShare ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedShare ? 'Đã sao chép' : 'Sao chép link'}</span>
              </button>
              <button
                type="button"
                onClick={handleShareToTelegram}
                className="py-2.5 px-3 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-600 text-white transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Gửi Telegram</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal xác nhận xóa bài học / xóa toàn bộ */}
      {showDeleteConfirm && !isSharedMode && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Xóa học liệu?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {activeDeck.isSingleLesson && lessons.length > 1
                    ? `Bạn muốn xóa riêng bài "${activeDeck.title}" hay xóa toàn bộ ${lessons.length} bài?`
                    : 'Hành động này sẽ xóa các thẻ ôn tập hiện tại trên máy chủ và không thể hoàn tác.'}
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              {activeDeck.isSingleLesson && lessons.length > 1 && (
                <button
                  onClick={confirmDeleteSingleLesson}
                  className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white transition cursor-pointer"
                >
                  Xóa riêng bài đang chọn
                </button>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="py-2.5 px-3 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  onClick={confirmDeleteAll}
                  className="py-2.5 px-3 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer"
                >
                  Xóa toàn bộ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
