import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Sparkles,
  Sun,
  Moon,
  AlertTriangle,
  X,
  Copy,
  Check,
  Users,
  Send,
  Home
} from 'lucide-react';
import FlashcardSection from './components/FlashcardSection.jsx';
import SummarySection from './components/SummarySection.jsx';
import ReportSection from './components/ReportSection.jsx';
import WelcomeSection from './components/WelcomeSection.jsx';
import LessonHeroCard from './components/LessonHeroCard.jsx';
import FlameMascot, {
  getFlameTier,
  MASCOT_OPTIONS,
  getMascotPillClass
} from './components/FlameMascot.jsx';
import { TELEGRAM_BOT_URL } from './mockData.js';

const THEME_META = {
  light: {
    actionLabel: 'Tối',
    nextLabel: 'Chuyển sang giao diện Tối dịu mắt',
    headerColor: '#f8f9ff',
    bgColor: '#f8f9ff',
    ActionIcon: Moon
  },
  dark: {
    actionLabel: 'Sáng',
    nextLabel: 'Chuyển sang giao diện Sáng',
    headerColor: '#0f172a',
    bgColor: '#0f172a',
    ActionIcon: Sun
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

function getTelegramSdkUserName() {
  const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
  if (!tgUser) return '';
  const fullName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim();
  if (fullName) return fullName;
  if (tgUser.username) return `@${tgUser.username}`;
  return '';
}

function getInitialTelegramUserName() {
  const sdkName = getTelegramSdkUserName();
  if (sdkName) return sdkName;
  const params = new URLSearchParams(window.location.search);
  return params.get('name')?.trim() || '';
}

function getInitialWelcomeVisible() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('welcome') === '1') return true;
  if (params.get('share')) return false;
  if (params.get('user') || window.Telegram?.WebApp?.initDataUnsafe?.user?.id) {
    return false;
  }
  return true;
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

  const nextCorrect = prevCorrect + (isCorrect ? 1 : 0);
  const nextWrong = prevWrong + (isCorrect ? 0 : 1);
  const reviewedAtIso = new Date(nowMs).toISOString();
  const dueAtIso = new Date(nowMs + intervalMs).toISOString();
  const prevHistory = Array.isArray(prev.history) ? prev.history : [];
  const history = [...prevHistory.slice(-59), { at: reviewedAtIso, ok: isCorrect ? 1 : 0 }];

  return {
    level,
    streak,
    correctCount: nextCorrect,
    wrongCount: nextWrong,
    reviewed_count: nextCorrect + nextWrong,
    wrong_count: nextWrong,
    lastReviewedAt: reviewedAtIso,
    reviewed_at: reviewedAtIso,
    nextReviewAt: dueAtIso,
    due_at: dueAtIso,
    needs_review: !isCorrect || nextWrong >= 2,
    history
  };
}

function loadLocalSrs(scopeKey) {
  if (!scopeKey) return {};
  try {
    const raw = localStorage.getItem(`study_srs_${scopeKey}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalSrs(scopeKey, progressMap) {
  if (!scopeKey) return;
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
  const [activeTab, setActiveTab] = useState('flashcards'); // 'flashcards' | 'summary' | 'report' | 'upload'
  const [showWelcome, setShowWelcome] = useState(getInitialWelcomeVisible);
  const [telegramUserName, setTelegramUserName] = useState(getInitialTelegramUserName);
  const [lessons, setLessons] = useState([]);
  const [selectedLessonId, setSelectedLessonId] = useState('all');
  const [focusCardIds, setFocusCardIds] = useState(null);
  const [focusSessionKey, setFocusSessionKey] = useState(0);
  const [srsProgress, setSrsProgress] = useState({});
  const [reviewStats, setReviewStats] = useState(null);
  const [userId, setUserId] = useState(null);
  const [authMode, setAuthMode] = useState('guest'); // 'telegram_me' | 'study_token' | 'shared' | 'guest'
  const [studyToken, setStudyToken] = useState(null);
  const [isSharedMode, setIsSharedMode] = useState(false);
  const [sharedTitle, setSharedTitle] = useState('');
  const [shareCode, setShareCode] = useState(null);
  const [loading, setLoading] = useState(false);
  const [theme, setTheme] = useState(getInitialTheme);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [shareModal, setShareModal] = useState(null);
  const [sharingLoading, setSharingLoading] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [streak, setStreak] = useState(() => computeLocalDailyStreak('guest'));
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
  const fetchSeqRef = useRef(0);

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
    : 'guest';

  const readSessionToken = (uid) => {
    if (!uid) return '';
    try {
      return sessionStorage.getItem(`study_session_token_${uid}`) || '';
    } catch {
      return '';
    }
  };

  const buildAuthHeaders = (modeOverride = authMode, targetUid = userId, tokenOverride = undefined) => {
    const headers = {};
    const tgInitData = window.Telegram?.WebApp?.initData;

    // Khi đang chạy trong Telegram Mini App -> LUÔN gửi duy nhất chữ ký initData của chính chủ Telegram
    if (modeOverride === 'telegram_me' && tgInitData) {
      headers['X-Telegram-Init-Data'] = tgInitData;
      return headers;
    }

    const token =
      tokenOverride !== undefined ? tokenOverride : studyToken || readSessionToken(targetUid);
    if (token) {
      headers['X-Study-Token'] = token;
    }
    return headers;
  };

  const buildStudyApiPath = (suffix = '', modeOverride = authMode, targetUid = userId) => {
    if (modeOverride === 'telegram_me') {
      return `/api/me${suffix}`;
    }
    return `/api/study/${encodeURIComponent(targetUid)}${suffix}`;
  };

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

  useEffect(() => {
    if (window.Telegram?.WebApp) {
      const tg = window.Telegram.WebApp;
      tg.ready();
      tg.expand();
    }

    // Dọn sạch mọi key token cũ từng lưu trong localStorage để tránh lưu phiên lâu dài trên thiết bị dùng chung
    try {
      localStorage.removeItem('study_user_id');
      localStorage.removeItem('study_user_token');
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith('study_token_')) {
          localStorage.removeItem(k);
        }
      }
    } catch {
      // ignore
    }

    const resetActiveDeckState = () => {
      setLessons([]);
      setSelectedLessonId('all');
      setSrsProgress({});
      setReviewStats(null);
      setFocusCardIds(null);
    };

    const syncFromLocation = () => {
      resetActiveDeckState();
      const params = new URLSearchParams(window.location.search);
      const urlName = params.get('name')?.trim() || '';
      const sdkName = getTelegramSdkUserName();

      const shareParam = params.get('share')?.trim();
      if (shareParam) {
        setAuthMode('shared');
        setIsSharedMode(true);
        setShareCode(shareParam);
        setShowWelcome(false);
        setUserId(null);
        setStudyToken(null);
        setTelegramUserName(sdkName || '');
        setSrsProgress(loadLocalSrs(`share_${shareParam}`));
        setStreak(computeLocalDailyStreak(`share_${shareParam}`));
        fetchSharedData(shareParam);
        return;
      }

      setIsSharedMode(false);
      setShareCode(null);

      // ƯU TIÊN TUYỆT ĐỐI 1: Nếu đang mở trong Telegram Mini App (có chữ ký initData thật)
      // -> Khóa cứng định danh vào tài khoản Telegram đang đăng nhập qua /api/me, BỎ QUA hoàn toàn ?user & ?token trên URL!
      const tgInitData = window.Telegram?.WebApp?.initData;
      const tgUserId = window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
      const tgUid = tgUserId ? String(tgUserId) : '';
      if (tgInitData && tgUid) {
        setAuthMode('telegram_me');
        setUserId(tgUid);
        setStudyToken(null);
        setTelegramUserName(sdkName);
        setSrsProgress(loadLocalSrs(`user_${tgUid}`));
        setStreak(computeLocalDailyStreak(`user_${tgUid}`));
        fetchUserData(tgUid, 'telegram_me', '');
        return;
      }

      // ƯU TIÊN 2: Mở ngoài trình duyệt bằng link cá nhân có chữ ký HMAC (?user=...&token=...)
      const urlUser = params.get('user')?.trim() || '';
      const urlToken = params.get('token')?.trim() || '';
      if (urlUser) {
        const effectiveToken = urlToken || readSessionToken(urlUser);
        if (urlToken) {
          try {
            sessionStorage.setItem(`study_session_token_${urlUser}`, urlToken);
            // Xóa token khỏi thanh địa chỉ ngay sau khi nạp vào sessionStorage để tránh copy URL làm lộ token cá nhân
            const cleanParams = new URLSearchParams(window.location.search);
            cleanParams.delete('token');
            const nextQuery = cleanParams.toString();
            const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
            window.history.replaceState(null, '', nextUrl);
          } catch {
            // ignore
          }
        }
        setAuthMode('study_token');
        setUserId(urlUser);
        setStudyToken(effectiveToken || null);
        setTelegramUserName(urlName);
        setSrsProgress(loadLocalSrs(`user_${urlUser}`));
        setStreak(computeLocalDailyStreak(`user_${urlUser}`));
        fetchUserData(urlUser, 'study_token', effectiveToken);
        return;
      }

      // Không có Telegram initData và không có link cá nhân -> Chế độ khách trống hoàn toàn
      setAuthMode('guest');
      setUserId(null);
      setStudyToken(null);
      setTelegramUserName(sdkName || urlName);
      setSrsProgress({});
      setStreak(computeLocalDailyStreak('guest'));
    };

    syncFromLocation();
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, []);

  const applyLoadedLessons = (loadedLessons) => {
    if (!Array.isArray(loadedLessons) || loadedLessons.length === 0) return;
    setLessons(loadedLessons);
    const latestLesson = loadedLessons[loadedLessons.length - 1];
    setSelectedLessonId(latestLesson?.lesson_id || 'all');
  };

  const fetchSharedData = async (code) => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    try {
      const res = await fetch(`/api/share/${encodeURIComponent(code)}`, {
        signal: AbortSignal.timeout(15000)
      });
      if (seq !== fetchSeqRef.current) return;
      if (res.ok) {
        const data = await res.json();
        if (seq !== fetchSeqRef.current) return;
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
      if (seq !== fetchSeqRef.current) return;
      console.warn('Lỗi tải link chia sẻ:', err);
      setToast({ type: 'error', text: 'Không thể kết nối máy chủ để mở link chia sẻ.' });
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  };

  const fetchUserData = async (uId, mode = 'study_token', tokenOverride = '') => {
    if (!uId && mode !== 'telegram_me') return;
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setReviewStats(null);
    try {
      const endpoint = buildStudyApiPath('', mode, uId);
      const res = await fetch(endpoint, {
        cache: 'no-store',
        headers: buildAuthHeaders(mode, uId, tokenOverride),
        signal: AbortSignal.timeout(15000)
      });
      if (seq !== fetchSeqRef.current) return;
      if (res.ok) {
        const data = await res.json();
        if (seq !== fetchSeqRef.current) return;
        const resolvedUid = String(data.userId || uId);
        // Kiểm tra phòng vệ kép: nếu server trả userId khác kỳ vọng -> hủy ngay, không hiển thị
        if (uId && String(resolvedUid) !== String(uId)) {
          setLessons([]);
          setSelectedLessonId('all');
          setSrsProgress({});
          setShowWelcome(true);
          return;
        }
        setUserId(resolvedUid);
        if (data.userName && !getTelegramSdkUserName()) {
          setTelegramUserName(data.userName);
        }
        const srsKey = `user_${resolvedUid}`;
        if (data.srsProgress && typeof data.srsProgress === 'object') {
          const merged = { ...loadLocalSrs(srsKey), ...data.srsProgress };
          setSrsProgress(merged);
          saveLocalSrs(srsKey, merged);
        }
        fetch(buildStudyApiPath('/checkin', mode, resolvedUid), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...buildAuthHeaders(mode, resolvedUid, tokenOverride)
          },
          body: JSON.stringify({ dateKey: getLocalDateKey() }),
          signal: AbortSignal.timeout(10000)
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((checkinData) => {
            if (seq !== fetchSeqRef.current) return;
            if (checkinData?.streak) {
              setStreak(checkinData.streak);
              try {
                localStorage.setItem(`study_streak_${srsKey}`, JSON.stringify(checkinData.streak));
              } catch {
                // ignore
              }
            }
          })
          .catch(() => {});

        if (Array.isArray(data.lessons) && data.lessons.length > 0) {
          applyLoadedLessons(data.lessons);
          setShowWelcome(false);
        } else if (data.flashcards?.length > 0) {
          applyLoadedLessons([
            {
              lesson_id: `user_${resolvedUid}`,
              title: 'Bộ Học Liệu Cá Nhân',
              summary: [],
              flashcards: data.flashcards,
              mcqs: data.mcqs || []
            }
          ]);
          setShowWelcome(false);
        } else {
          setLessons([]);
          setSelectedLessonId('all');
          setShowWelcome(true);
        }
      } else if (res.status === 404) {
        setLessons([]);
        setSelectedLessonId('all');
        setSrsProgress(uId ? loadLocalSrs(`user_${uId}`) : {});
        setShowWelcome(true);
      } else if (res.status === 401 || res.status === 403) {
        setLessons([]);
        setSelectedLessonId('all');
        setSrsProgress({});
        setShowWelcome(true);
        setToast({
          type: 'info',
          text: 'Link ôn tập không hợp lệ hoặc không thuộc tài khoản này. Vui lòng mở Mini App từ Telegram hoặc dùng đúng link bot đã gửi.'
        });
      }
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      setLessons([]);
      setSelectedLessonId('all');
      console.warn('Không thể kết nối StudyBackend:', err);
      setToast({
        type: 'error',
        text: 'Kết nối máy chủ chậm hoặc tạm gián đoạn. Vui lòng thử tải lại.'
      });
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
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
      title:
        isSharedMode && sharedTitle
          ? sharedTitle
          : lessons.length > 1
          ? `Tất Cả Bài Học (${lessons.length} bài)`
          : lessons[0]?.title || 'Bộ Học Liệu',
      summary: lessons.flatMap((l) => l.summary || []),
      flashcards: lessons.flatMap((l) => l.flashcards || []),
      mcqs: lessons.flatMap((l) => l.mcqs || []),
      isSingleLesson: false
    };
  }, [lessons, selectedLessonId, isSharedMode, sharedTitle]);

  const totalCardsAllLessons = useMemo(
    () => lessons.reduce((sum, l) => sum + (l.flashcards?.length || 0), 0),
    [lessons]
  );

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
      const dueIso = p?.due_at || p?.nextReviewAt;
      if (dueIso && new Date(dueIso).getTime() <= now) {
        due += 1;
      }
    }
    return { mastered, learning, fresh, due };
  }, [activeDeck.flashcards, srsProgress]);

  const totalDueAllLessons = useMemo(() => {
    const now = Date.now();
    const seen = new Set();
    let count = 0;
    for (const l of lessons) {
      for (const c of l.flashcards || []) {
        const cid = String(c.id);
        if (seen.has(cid)) continue;
        seen.add(cid);
        const p = srsProgress[cid];
        const dueIso = p?.due_at || p?.nextReviewAt;
        if (dueIso && new Date(dueIso).getTime() <= now) {
          count += 1;
        }
      }
    }
    return count;
  }, [lessons, srsProgress]);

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

    if (!isSharedMode && (authMode === 'telegram_me' || userId)) {
      try {
        const res = await fetch(buildStudyApiPath('/progress'), {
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

  const handleEnterAppFromWelcome = () => {
    setFocusCardIds(null);
    setActiveTab('flashcards');
    setShowWelcome(false);
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  };

  const handleOpenReportFromWelcome = () => {
    setActiveTab('report');
    setShowWelcome(false);
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  };

  const handleStudyLessonFromReport = (lessonId, targetCardIds = null) => {
    setSelectedLessonId(lessonId || 'all');
    setFocusCardIds(Array.isArray(targetCardIds) && targetCardIds.length > 0 ? targetCardIds : null);
    setFocusSessionKey((k) => k + 1);
    setReviewStats(null);
    setActiveTab('flashcards');
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  };

  const handleSelectLesson = (lessonId) => {
    setSelectedLessonId(lessonId);
    setFocusCardIds(null);
    setReviewStats(null);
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
      setToast({
        type: 'info',
        text: 'Hãy gửi tài liệu vào Bot Telegram để tạo link chia sẻ riêng cho lớp học.'
      });
      return;
    }

    setSharingLoading(true);
    try {
      const scope = activeDeck.isSingleLesson ? activeDeck.id : 'all';
      const res = await fetch(buildStudyApiPath('/share'), {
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
        setToast({
          type: 'error',
          text: 'Không thể tạo link chia sẻ lúc này. Vui lòng thử lại sau.'
        });
      }
    } catch {
      setToast({
        type: 'error',
        text: 'Không thể kết nối máy chủ để tạo link chia sẻ.'
      });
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
    const tgShareUrl = `https://t.me/share/url?url=${encodeURIComponent(
      shareModal.shareUrl
    )}&text=${encodeURIComponent(shareText)}`;
    if (window.Telegram?.WebApp?.openTelegramLink) {
      window.Telegram.WebApp.openTelegramLink(tgShareUrl);
    } else {
      window.open(tgShareUrl, '_blank', 'noopener,noreferrer');
    }
  };

  // Xóa riêng bài đang chọn (gọi từ nút "Xóa bài này" bên trong LessonHeroCard)
  const confirmDeleteSingleLesson = async () => {
    setShowDeleteConfirm(false);
    if (!activeDeck.isSingleLesson || !userId) return;

    try {
      const res = await fetch(
        buildStudyApiPath(`/lessons/${encodeURIComponent(activeDeck.id)}`),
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
          setLessons([]);
          setSelectedLessonId('all');
        }
        if (data.srsProgress) {
          setSrsProgress(data.srsProgress);
          saveLocalSrs(srsStorageKey, data.srsProgress);
        }
        setReviewStats(null);
        setToast({ type: 'success', text: 'Đã xóa riêng bài học đã chọn.' });
      } else if (res.status === 401 || res.status === 403) {
        setToast({
          type: 'error',
          text: 'Không có quyền xóa. Hãy mở Mini App trực tiếp từ Telegram.'
        });
      } else {
        setToast({ type: 'error', text: 'Không thể xóa bài học này.' });
      }
    } catch (e) {
      setToast({ type: 'error', text: 'Lỗi kết nối khi xóa: ' + e.message });
    }
  };

  const flashcardCount = activeDeck.flashcards.length;
  const summaryCount = activeDeck.summary.length;
  const currentThemeMeta = THEME_META[theme] || THEME_META.light;
  const ThemeActionIcon = currentThemeMeta.ActionIcon;
  const flameTier = getFlameTier(streak.current);
  const activeMascotMeta = MASCOT_OPTIONS.find((m) => m.id === mascotId) || MASCOT_OPTIONS[0];
  const mascotPillCls = getMascotPillClass(mascotId, streak.current);
  const last7Days = useMemo(() => buildLast7Days(streak.history), [streak.history]);

  // Modal Chuỗi Ngày Học & Chọn 6 Linh Vật Đồng Hành
  const renderStreakModal = () => {
    if (!showStreakModal) return null;
    return (
      <div
        className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={() => setShowStreakModal(false)}
      >
        <div
          className="w-full max-w-sm max-h-[90vh] overflow-y-auto no-scrollbar bg-stitch-card dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-xl space-y-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between">
            <div>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${mascotPillCls}`}
              >
                Cấp {flameTier.level} • {flameTier.name}
              </span>
              <h3 className="text-lg font-extrabold text-stitch-ink dark:text-slate-50 mt-1.5">
                Chuỗi Ngày Học Tập
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowStreakModal(false)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-stitch-low dark:bg-slate-800/80 rounded-2xl p-3.5 flex items-center gap-3.5">
            <FlameMascot mascot={mascotId} streak={streak.current} className="w-16 h-16" />
            <div className="min-w-0">
              <div className="text-3xl font-extrabold text-stitch-ink dark:text-white leading-none tabular-nums">
                {streak.current}{' '}
                <span className="text-sm font-bold text-stitch-muted dark:text-slate-400">
                  ngày
                </span>
              </div>
              <p className="text-xs text-stitch-muted dark:text-slate-400 mt-1">
                Kỷ lục cao nhất:{' '}
                <b className="text-stitch-ink dark:text-slate-200">{streak.best} ngày</b>
              </p>
              {flameTier.nextTarget ? (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-1">
                  Còn {Math.max(1, flameTier.nextTarget - streak.current)} ngày lên{' '}
                  {flameTier.nextName}
                </p>
              ) : (
                <p className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold mt-1">
                  Bạn đã đạt cấp tối thượng!
                </p>
              )}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-stitch-muted dark:text-slate-400 mb-2">
              7 ngày gần nhất
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {last7Days.map((day) => (
                <div
                  key={day.key}
                  className={`flex flex-col items-center py-2 px-1 rounded-xl border text-center ${
                    day.active
                      ? `${mascotPillCls} font-bold`
                      : 'bg-stitch-low/60 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-700 text-slate-400 dark:text-slate-500'
                  } ${day.isToday ? 'ring-2 ring-stitch-indigo/40' : ''}`}
                >
                  <span className="text-[10px] font-semibold">{day.label}</span>
                  <span className="mt-1 text-xs leading-none">
                    {day.active ? '🔥' : day.dayNum}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stitch-muted dark:text-slate-400">
                Linh vật đồng hành
              </span>
              <span className="text-[11px] font-semibold text-stitch-primary dark:text-indigo-400">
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
                        ? 'bg-stitch-primary-fixed/80 dark:bg-indigo-500/20 border-stitch-indigo ring-2 ring-stitch-indigo/25 text-stitch-on-primary-fixed dark:text-indigo-200'
                        : 'bg-stitch-low/70 dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700 hover:border-indigo-400/60 text-stitch-muted dark:text-slate-300'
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
            type="button"
            onClick={() => setShowStreakModal(false)}
            className="w-full py-2.5 px-4 bg-stitch-indigo hover:bg-stitch-primary text-white font-semibold text-xs sm:text-sm rounded-xl transition cursor-pointer"
          >
            Tiếp tục giữ lửa hôm nay!
          </button>
        </div>
      </div>
    );
  };

  if (showWelcome) {
    return (
      <>
        <WelcomeSection
          theme={theme}
          onToggleTheme={handleToggleTheme}
          telegramUserName={telegramUserName}
          streak={streak}
          mascotId={mascotId}
          hasExistingLessons={lessons.length > 0}
          lessonCount={lessons.length}
          cardCount={totalCardsAllLessons}
          onEnterApp={handleEnterAppFromWelcome}
          onOpenReport={handleOpenReportFromWelcome}
          onOpenStreakModal={() => setShowStreakModal(true)}
        />
        {renderStreakModal()}
      </>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-stitch-bg dark:bg-[#0f172a] text-stitch-ink dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* 1. Sticky Top Navigation Bar + 3-Tab Segmented Control */}
      <header className="sticky top-0 z-30 bg-stitch-bg/95 dark:bg-[#0f172a]/95 backdrop-blur-md border-b border-slate-200/60 dark:border-slate-800/80 transition-colors duration-200">
        <div className="max-w-xl mx-auto px-3.5 sm:px-4 pt-2.5 pb-2 space-y-2.5">
          {/* Top Brand & Action Row */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('flashcards');
                window.scrollTo?.({ top: 0, behavior: 'smooth' });
              }}
              className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-stitch-indigo to-stitch-violet text-white flex items-center justify-center shrink-0 shadow-sm shadow-indigo-500/20 group-active:scale-95 transition">
                <Sparkles className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-[16px] sm:text-[17px] font-bold tracking-tight text-stitch-ink dark:text-slate-100 leading-tight truncate">
                  StudyAI Portal
                </h1>
                <p className="text-[11px] font-medium text-stitch-muted dark:text-slate-400 leading-tight whitespace-nowrap truncate mt-0.5">
                  Học Tập &amp; Ôn Thi AI
                </p>
              </div>
            </button>

            {/* Right Controls: Animated Mascot Streak, Theme Switcher, Home (Welcome) */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowStreakModal(true)}
                title={`Chuỗi ${streak.current} ngày liên tiếp • ${activeMascotMeta.fullName}`}
                aria-label={`Chuỗi học tập ${streak.current} ngày liên tiếp`}
                className={`px-2 py-1.5 rounded-xl text-xs font-extrabold tabular-nums flex items-center gap-1 min-h-[36px] transition active:scale-95 cursor-pointer border ${mascotPillCls}`}
              >
                <FlameMascot
                  mascot={mascotId}
                  streak={streak.current}
                  className="w-4.5 h-4.5"
                  celebrate={flameCelebrate}
                />
                <span>{streak.current}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleTheme}
                title={currentThemeMeta.nextLabel}
                aria-label={currentThemeMeta.nextLabel}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-stitch-low dark:bg-[#1e293b] hover:bg-stitch-container dark:hover:bg-slate-700 text-stitch-muted dark:text-slate-200 border border-slate-200/60 dark:border-slate-700/80 text-xs font-semibold min-h-[36px] transition active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <ThemeActionIcon className="w-3.5 h-3.5 text-stitch-muted dark:text-amber-400 shrink-0" />
                <span>{currentThemeMeta.actionLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowWelcome(true);
                  window.scrollTo?.({ top: 0, behavior: 'smooth' });
                }}
                title="Về trang chào mừng"
                aria-label="Về trang chào mừng"
                className="w-9 h-9 rounded-xl flex items-center justify-center bg-stitch-low dark:bg-[#1e293b] hover:bg-stitch-container dark:hover:bg-slate-700 text-stitch-muted dark:text-slate-200 border border-slate-200/60 dark:border-slate-700/80 transition active:scale-95 cursor-pointer"
              >
                <Home className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 3-Tab Segmented Control Bar */}
          <nav
            aria-label="Điều hướng chính"
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stitch-low dark:bg-[#1e293b]"
          >
            <button
              type="button"
              onClick={() => setActiveTab('flashcards')}
              className={`py-2 px-2 rounded-lg text-[13px] transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'flashcards'
                  ? 'bg-stitch-card dark:bg-slate-900 text-stitch-primary dark:text-indigo-300 font-semibold shadow-2xs'
                  : 'text-stitch-muted dark:text-slate-400 font-medium hover:text-stitch-ink dark:hover:text-slate-200'
              }`}
            >
              <span>Flashcard</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[11px] leading-none font-bold tabular-nums ${
                  activeTab === 'flashcards'
                    ? 'bg-stitch-primary-fixed dark:bg-indigo-500/30 text-stitch-on-primary-fixed dark:text-indigo-200'
                    : 'bg-stitch-high dark:bg-slate-700 text-stitch-muted dark:text-slate-300'
                }`}
              >
                {flashcardCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('summary')}
              className={`py-2 px-2 rounded-lg text-[13px] transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'summary'
                  ? 'bg-stitch-card dark:bg-slate-900 text-stitch-primary dark:text-indigo-300 font-semibold shadow-2xs'
                  : 'text-stitch-muted dark:text-slate-400 font-medium hover:text-stitch-ink dark:hover:text-slate-200'
              }`}
            >
              <span>Tóm tắt</span>
              {summaryCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] leading-none font-bold tabular-nums ${
                    activeTab === 'summary'
                      ? 'bg-stitch-primary-fixed dark:bg-indigo-500/30 text-stitch-on-primary-fixed dark:text-indigo-200'
                      : 'bg-stitch-high dark:bg-slate-700 text-stitch-muted dark:text-slate-300'
                  }`}
                >
                  {summaryCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('report')}
              className={`py-2 px-2 rounded-lg text-[13px] transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'report'
                  ? 'bg-stitch-card dark:bg-slate-900 text-stitch-primary dark:text-indigo-300 font-semibold shadow-2xs'
                  : 'text-stitch-muted dark:text-slate-400 font-medium hover:text-stitch-ink dark:hover:text-slate-200'
              }`}
            >
              <span>Báo cáo</span>
              {totalDueAllLessons > 0 && (
                <span
                  className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                  title={`${totalDueAllLessons} thẻ đến hạn ôn`}
                />
              )}
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="max-w-xl mx-auto px-4 pt-4 pb-6 space-y-4 flex-1 w-full">
        {toast && (
          <div
            className={`px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 border ${
              toast.type === 'success'
                ? 'bg-[#ecfdf5] dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                : toast.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                : 'bg-stitch-low dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800/60 text-stitch-primary dark:text-indigo-300'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="opacity-70 hover:opacity-100 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {loading && (
          <div className="p-3 bg-stitch-low dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/60 text-stitch-primary dark:text-indigo-300 text-xs font-medium rounded-xl text-center">
            Đang tải dữ liệu học tập...
          </div>
        )}

        {/* Lesson Hero Card hiển thị ở tab Flashcard và Tóm tắt */}
        {(activeTab === 'flashcards' || activeTab === 'summary') && lessons.length > 0 && (
          <LessonHeroCard
            activeDeck={activeDeck}
            lessons={lessons}
            selectedLessonId={selectedLessonId}
            onSelectLesson={handleSelectLesson}
            srsSummary={srsSummary}
            reviewStats={reviewStats}
            isSharedMode={isSharedMode}
            sharingLoading={sharingLoading}
            onCreateShare={handleCreateShare}
            onRequestDelete={() => setShowDeleteConfirm(true)}
          />
        )}

        {/* Trạng thái chưa có bài học nào */}
        {(activeTab === 'flashcards' || activeTab === 'summary') && lessons.length === 0 && !loading && (
          <div className="bg-stitch-card dark:bg-[#1e293b] rounded-2xl p-6 hairline-card text-center space-y-3.5">
            <div className="w-12 h-12 rounded-2xl bg-stitch-primary-fixed dark:bg-indigo-500/20 text-stitch-primary dark:text-indigo-300 flex items-center justify-center mx-auto">
              <Send className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-[17px] font-bold text-stitch-ink dark:text-slate-100">
                Bạn chưa có bộ học liệu nào
              </h2>
              <p className="text-[13px] text-stitch-muted dark:text-slate-400 leading-relaxed">
                Hãy gửi slide PDF, ảnh chụp bảng hoặc ghi âm bài giảng vào Bot Telegram — AI sẽ tự tạo Flashcard và Tóm tắt cho bạn ngay lập tức.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (window.Telegram?.WebApp?.openTelegramLink) {
                  window.Telegram.WebApp.openTelegramLink(TELEGRAM_BOT_URL);
                } else {
                  window.open(TELEGRAM_BOT_URL, '_blank', 'noopener,noreferrer');
                }
              }}
              className="w-full py-3 px-4 rounded-xl bg-stitch-indigo hover:bg-stitch-primary text-white text-[13.5px] font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>Mở Bot Telegram gửi tài liệu</span>
            </button>
          </div>
        )}

        {activeTab === 'flashcards' && lessons.length > 0 && (
          <FlashcardSection
            key={`${activeDeck.id}_${focusSessionKey}`}
            cards={activeDeck.flashcards}
            mcqs={activeDeck.mcqs}
            srsProgress={srsProgress}
            focusCardIds={focusCardIds}
            focusSessionKey={focusSessionKey}
            onClearFocus={() => setFocusCardIds(null)}
            onCardReview={handleCardReview}
            onReviewFinish={(st) => setReviewStats(st)}
          />
        )}

        {activeTab === 'summary' && lessons.length > 0 && (
          <SummarySection
            summary={activeDeck.summary}
            flashcardCount={flashcardCount}
            onStartFlashcards={() => setActiveTab('flashcards')}
          />
        )}

        {activeTab === 'report' && (
          <ReportSection
            lessons={lessons}
            srsProgress={srsProgress}
            streak={streak}
            last7Days={last7Days}
            mascotId={mascotId}
            onOpenStreakModal={() => setShowStreakModal(true)}
            onStudyLesson={handleStudyLessonFromReport}
          />
        )}
      </main>

      {/* Subtle Footer */}
      <footer className="py-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-[12px] text-stitch-muted dark:text-slate-400 transition-colors duration-200 space-y-1">
        <p>Trợ Lý Học Tập Telegram Bot &amp; Google Gemini AI</p>
        <button
          type="button"
          onClick={() => {
            setShowWelcome(true);
            window.scrollTo?.({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-stitch-primary dark:text-indigo-400 hover:underline cursor-pointer"
        >
          <Home className="w-3.5 h-3.5" />
          <span>Về trang chào mừng</span>
        </button>
      </footer>

      {renderStreakModal()}

      {/* Modal Chia Sẻ Bộ Thẻ */}
      {shareModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShareModal(null)}
        >
          <div
            className="w-full max-w-sm bg-stitch-card dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-stitch-primary-fixed dark:bg-indigo-500/20 text-stitch-primary dark:text-indigo-300 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-stitch-ink dark:text-slate-50">
                    Chia sẻ bộ thẻ
                  </h3>
                  <p className="text-xs text-stitch-muted dark:text-slate-400 mt-0.5 leading-relaxed">
                    {shareModal.title} ({shareModal.cardCount} thẻ)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShareModal(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-stitch-low dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl p-2.5">
              <input
                type="text"
                readOnly
                value={shareModal.shareUrl}
                onFocus={(e) => e.target.select()}
                className="w-full bg-transparent text-xs text-stitch-ink dark:text-slate-200 font-mono focus:outline-none"
              />
            </div>

            <p className="text-[11px] text-stitch-muted dark:text-slate-400 leading-relaxed">
              Link ở chế độ chỉ xem &amp; ôn tập. Bạn bè có thể ôn thoải mái mà không thể chỉnh sửa hay xóa dữ liệu gốc của bạn.
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCopyShareUrl}
                className="py-2.5 px-3 rounded-xl text-xs font-semibold bg-stitch-indigo hover:bg-stitch-primary text-white transition flex items-center justify-center gap-1.5 cursor-pointer"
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

      {/* Modal xác nhận xóa riêng bài học đang chọn */}
      {showDeleteConfirm && !isSharedMode && userId && activeDeck.isSingleLesson && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            className="w-full max-w-sm bg-stitch-card dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stitch-ink dark:text-slate-50">
                  Xóa bài học này?
                </h3>
                <p className="text-xs text-stitch-muted dark:text-slate-400 mt-1 leading-relaxed">
                  Bạn muốn xóa riêng bài &ldquo;{activeDeck.title}&rdquo;? Hành động này không thể hoàn tác.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="py-2.5 px-3 rounded-xl text-xs font-semibold bg-stitch-low hover:bg-stitch-container dark:bg-slate-800 dark:hover:bg-slate-700 text-stitch-ink dark:text-slate-200 transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={confirmDeleteSingleLesson}
                className="py-2.5 px-3 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer"
              >
                Xóa bài này
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
