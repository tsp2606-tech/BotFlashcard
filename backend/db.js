import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_FILE = path.join(__dirname, 'data', 'study_database.json');
const DB_BACKUP_FILE = `${DB_FILE}.bak`;

// Hàng đợi ghi tuần tự (mutex trong tiến trình) tránh race condition khi nhiều user gửi bài cùng lúc
let writeQueue = Promise.resolve();
// Bộ nhớ đệm đọc DB kết hợp kiểm tra mtime để giảm I/O đĩa khi nhiều request gọi đồng thời
let cachedDB = null;
let cachedMtimeMs = -1;

function cloneDB(data) {
  return typeof structuredClone === 'function'
    ? structuredClone(data)
    : JSON.parse(JSON.stringify(data));
}

function runSerialized(task) {
  const next = writeQueue.then(task, task);
  writeQueue = next.catch(() => {});
  return next;
}

function emptyDB() {
  return { users: {}, shares: {} };
}

async function ensureDB() {
  await fs.mkdir(path.dirname(DB_FILE), { recursive: true });
  try {
    await fs.access(DB_FILE);
  } catch {
    await atomicWriteFile(DB_FILE, JSON.stringify(emptyDB(), null, 2));
  }
}

async function atomicWriteFile(filePath, content) {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  await fs.writeFile(tmpPath, content, 'utf-8');
  try {
    await fs.rename(tmpPath, filePath);
  } catch (err) {
    if (err.code === 'EPERM' || err.code === 'EACCES') {
      await fs.copyFile(tmpPath, filePath);
      await fs.unlink(tmpPath).catch(() => {});
    } else {
      await fs.unlink(tmpPath).catch(() => {});
      throw err;
    }
  }
}

function normalizeDB(parsed) {
  if (!parsed || typeof parsed !== 'object') return emptyDB();
  return {
    users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
    shares: parsed.shares && typeof parsed.shares === 'object' ? parsed.shares : {}
  };
}

async function readDBInternal() {
  await ensureDB();
  try {
    const st = await fs.stat(DB_FILE);
    if (cachedDB && st.mtimeMs === cachedMtimeMs) {
      return cloneDB(cachedDB);
    }
    const raw = await fs.readFile(DB_FILE, 'utf-8');
    const parsed = normalizeDB(JSON.parse(raw));
    cachedDB = cloneDB(parsed);
    cachedMtimeMs = st.mtimeMs;
    return parsed;
  } catch (err) {
    console.error('[DB] Lỗi đọc JSON chính, thử khôi phục từ bản backup:', err.message);
    try {
      const backupRaw = await fs.readFile(DB_BACKUP_FILE, 'utf-8');
      const restored = normalizeDB(JSON.parse(backupRaw));
      await atomicWriteFile(DB_FILE, JSON.stringify(restored, null, 2));
      const st = await fs.stat(DB_FILE).catch(() => null);
      cachedDB = cloneDB(restored);
      cachedMtimeMs = st ? st.mtimeMs : -1;
      return restored;
    } catch {
      // ignore backup failure
    }
    const empty = emptyDB();
    cachedDB = cloneDB(empty);
    cachedMtimeMs = -1;
    return empty;
  }
}

async function writeDBInternal(data) {
  await ensureDB();
  const normalized = normalizeDB(data);
  const serialized = JSON.stringify(normalized, null, 2);
  await fs.copyFile(DB_FILE, DB_BACKUP_FILE).catch(() => {});
  await atomicWriteFile(DB_FILE, serialized);
  const st = await fs.stat(DB_FILE).catch(() => null);
  cachedDB = cloneDB(normalized);
  cachedMtimeMs = st ? st.mtimeMs : -1;
}

export async function readDB() {
  await writeQueue;
  return readDBInternal();
}

export async function writeDB(data) {
  return runSerialized(() => writeDBInternal(data));
}

export async function updateUserProfile(userId, userName = '') {
  const cleanName = typeof userName === 'string' ? userName.trim() : '';
  if (!cleanName) return null;
  return runSerialized(async () => {
    const db = await readDBInternal();
    const key = String(userId);
    if (!db.users[key]) return null;
    if (db.users[key].userName !== cleanName) {
      db.users[key].userName = cleanName;
      db.users[key].updated_at = new Date().toISOString();
      await writeDBInternal(db);
    }
    return db.users[key].userName;
  });
}

export async function getUserData(userId) {
  const db = await readDB();
  return db.users[String(userId)] || null;
}

export async function saveUserData(userId, userObj) {
  return runSerialized(async () => {
    const db = await readDBInternal();
    const key = String(userId);
    db.users[key] = {
      ...userObj,
      updated_at: new Date().toISOString()
    };
    await writeDBInternal(db);
    return db.users[key];
  });
}

export async function appendStudyMaterial(userId, newLesson, userName = '') {
  return runSerialized(async () => {
    const db = await readDBInternal();
    const key = String(userId);
    const cleanName = typeof userName === 'string' ? userName.trim() : '';
    if (!db.users[key]) {
      db.users[key] = {
        userId: key,
        userName: cleanName,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        remindersEnabled: true,
        lastReminderAt: null,
        streak: { current: 0, best: 0, lastActiveDate: null, history: [] },
        lessons: [],
        allFlashcards: [],
        allMCQs: [],
        srsProgress: {}
      };
    }

    const user = db.users[key];
    if (cleanName) {
      user.userName = cleanName;
    }
    if (!user.srsProgress || typeof user.srsProgress !== 'object') {
      user.srsProgress = {};
    }
    if (typeof user.remindersEnabled !== 'boolean') {
      user.remindersEnabled = true;
    }

    user.lessons.push(newLesson);

    if (Array.isArray(newLesson.flashcards)) {
      user.allFlashcards.push(...newLesson.flashcards);
    }
    if (Array.isArray(newLesson.mcqs)) {
      user.allMCQs.push(...newLesson.mcqs);
    }
    user.updated_at = new Date().toISOString();

    await writeDBInternal(db);
    return user;
  });
}

/**
 * Xóa riêng 1 bài học của user, tự động dựng lại danh sách flashcard và dọn tiến độ SRS thừa.
 */
export async function deleteLesson(userId, lessonId) {
  return runSerialized(async () => {
    const db = await readDBInternal();
    const key = String(userId);
    const user = db.users[key];
    if (!user || !Array.isArray(user.lessons)) return null;

    const beforeLen = user.lessons.length;
    user.lessons = user.lessons.filter((l) => String(l.lesson_id) !== String(lessonId));
    if (user.lessons.length === beforeLen) return null;

    user.allFlashcards = user.lessons.flatMap((l) => l.flashcards || []);
    user.allMCQs = user.lessons.flatMap((l) => l.mcqs || []);

    // Dọn tiến độ SRS của các thẻ thuộc bài đã xóa
    if (user.srsProgress && typeof user.srsProgress === 'object') {
      const validIds = new Set(user.allFlashcards.map((c) => String(c.id)));
      for (const cid of Object.keys(user.srsProgress)) {
        if (!validIds.has(cid)) {
          delete user.srsProgress[cid];
        }
      }
    }

    // Dọn hoặc đồng bộ lại các link chia sẻ liên quan đến bài đã xóa
    if (db.shares && typeof db.shares === 'object') {
      for (const [code, entry] of Object.entries(db.shares)) {
        if (String(entry.ownerId) !== key) continue;
        if (String(entry.scopeLessonId) === String(lessonId) || user.lessons.length === 0) {
          delete db.shares[code];
        } else if (String(entry.scopeLessonId) === 'all') {
          const cleanLessons = user.lessons.map((l) => ({
            lesson_id: l.lesson_id,
            title: l.title,
            created_at: l.created_at,
            summary: l.summary || [],
            flashcards: l.flashcards || [],
            mcqs: l.mcqs || []
          }));
          entry.lessons = cleanLessons;
          entry.flashcards = cleanLessons.flatMap((l) => l.flashcards);
          entry.mcqs = cleanLessons.flatMap((l) => l.mcqs);
          entry.title = cleanLessons.length > 1
            ? `Bộ Học Liệu Chung (${cleanLessons.length} bài)`
            : (cleanLessons[0]?.title || 'Bộ Học Liệu Chia Sẻ');
          entry.updated_at = new Date().toISOString();
        }
      }
    }

    user.updated_at = new Date().toISOString();
    await writeDBInternal(db);
    return user;
  });
}

export async function deleteUserData(userId) {
  return runSerialized(async () => {
    const db = await readDBInternal();
    const key = String(userId);
    if (db.users[key]) {
      delete db.users[key];
      // Gỡ toàn bộ link chia sẻ mồ côi của user đã xóa dữ liệu
      if (db.shares && typeof db.shares === 'object') {
        for (const [code, entry] of Object.entries(db.shares)) {
          if (String(entry.ownerId) === key) {
            delete db.shares[code];
          }
        }
      }
      await writeDBInternal(db);
      return true;
    }
    return false;
  });
}

/**
 * Tính toán lịch ôn lặp lại ngắt quãng (SRS) cho 1 thẻ flashcard.
 * - Sai / Chưa nhớ: reset streak = 0, mức 'learning', hẹn ôn lại sau 4 giờ.
 * - Đúng / Đã nhớ: tăng streak -> 1 ngày, 3 ngày, 7 ngày (đạt 'mastered'), rồi nhân đôi tối đa 30 ngày.
 */
function computeNextSrsState(prev = {}, isCorrect, nowMs = Date.now()) {
  const prevStreak = Number(prev.streak) || 0;
  const prevCorrect = Number(prev.correctCount) || 0;
  const prevWrong = Number(prev.wrongCount) || 0;

  let streak = 0;
  let level = 'learning';
  let intervalMs = 4 * 60 * 60 * 1000; // 4 giờ nếu quên

  if (isCorrect) {
    streak = prevStreak + 1;
    if (streak === 1) {
      level = 'learning';
      intervalMs = 24 * 60 * 60 * 1000; // 1 ngày
    } else if (streak === 2) {
      level = 'learning';
      intervalMs = 3 * 24 * 60 * 60 * 1000; // 3 ngày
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
  const history = [
    ...prevHistory.slice(-59),
    { at: reviewedAtIso, ok: isCorrect ? 1 : 0 }
  ];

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

export async function recordCardReview(userId, cardId, isCorrect) {
  return runSerialized(async () => {
    const db = await readDBInternal();
    const key = String(userId);
    const user = db.users[key];
    if (!user) return { ok: false, reason: 'USER_NOT_FOUND' };

    const cKey = String(cardId).trim();
    const allCards = Array.isArray(user.allFlashcards) ? user.allFlashcards : [];
    const cardExists = allCards.some((c) => String(c.id) === cKey);
    if (!cardExists) {
      return { ok: false, reason: 'CARD_NOT_FOUND' };
    }

    if (!user.srsProgress || typeof user.srsProgress !== 'object') {
      user.srsProgress = {};
    }

    const nextState = computeNextSrsState(user.srsProgress[cKey], Boolean(isCorrect));
    user.srsProgress[cKey] = nextState;
    user.updated_at = new Date().toISOString();

    await writeDBInternal(db);
    return { ok: true, cardId: cKey, state: nextState, srsProgress: user.srsProgress };
  });
}

export async function setUserReminderPreference(userId, enabled) {
  return runSerialized(async () => {
    const db = await readDBInternal();
    const key = String(userId);
    if (!db.users[key]) {
      db.users[key] = {
        userId: key,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        remindersEnabled: Boolean(enabled),
        lastReminderAt: null,
        lessons: [],
        allFlashcards: [],
        allMCQs: [],
        srsProgress: {}
      };
    } else {
      db.users[key].remindersEnabled = Boolean(enabled);
      db.users[key].updated_at = new Date().toISOString();
    }
    await writeDBInternal(db);
    return db.users[key].remindersEnabled;
  });
}

/**
 * Tìm danh sách user có thẻ đến hạn ôn (SRS) và chưa bị nhắc trong 20 giờ gần nhất.
 */
export async function getUsersWithDueCards(nowMs = Date.now(), minCooldownMs = 20 * 60 * 60 * 1000) {
  const db = await readDB();
  const dueUsers = [];

  for (const user of Object.values(db.users || {})) {
    if (user.remindersEnabled === false) continue;
    if (!Array.isArray(user.allFlashcards) || user.allFlashcards.length === 0) continue;

    if (user.lastReminderAt) {
      const lastMs = new Date(user.lastReminderAt).getTime();
      if (Number.isFinite(lastMs) && nowMs - lastMs < minCooldownMs) continue;
    }

    const srs = user.srsProgress || {};
    let dueCount = 0;
    let weakCount = 0;

    for (const card of user.allFlashcards) {
      const p = srs[String(card.id)];
      if (!p || !p.nextReviewAt) continue;
      const nextMs = new Date(p.nextReviewAt).getTime();
      if (Number.isFinite(nextMs) && nextMs <= nowMs) {
        dueCount += 1;
        if (p.level !== 'mastered') weakCount += 1;
      }
    }

    if (dueCount > 0) {
      dueUsers.push({
        userId: user.userId,
        userName: user.userName || '',
        dueCount,
        weakCount,
        totalCards: user.allFlashcards.length
      });
    }
  }

  return dueUsers;
}

export async function markUserReminded(userId, nowIso = new Date().toISOString()) {
  return runSerialized(async () => {
    const db = await readDBInternal();
    const user = db.users[String(userId)];
    if (!user) return false;
    user.lastReminderAt = nowIso;
    await writeDBInternal(db);
    return true;
  });
}

/**
 * Tạo (hoặc cập nhật) bản snapshot chia sẻ chỉ-xem cho cả lớp/nhóm học.
 * Không lưu thông tin nhạy cảm của chủ sở hữu khi trả về cho người xem.
 */
export async function createOrUpdateShare(userId, lessonId = 'all') {
  return runSerialized(async () => {
    const db = await readDBInternal();
    const user = db.users[String(userId)];
    if (!user || !Array.isArray(user.lessons) || user.lessons.length === 0) {
      return null;
    }

    let selectedLessons = user.lessons;
    let shareTitle = user.lessons.length > 1
      ? `Bộ Học Liệu Chung (${user.lessons.length} bài)`
      : (user.lessons[0]?.title || 'Bộ Học Liệu Chia Sẻ');

    if (lessonId && lessonId !== 'all') {
      const found = user.lessons.find((l) => String(l.lesson_id) === String(lessonId));
      if (!found) return null;
      selectedLessons = [found];
      shareTitle = found.title || 'Bài Học Chia Sẻ';
    }

    // Tái sử dụng shareCode nếu chủ sở hữu đã chia sẻ đúng phạm vi (ownerId + lessonId)
    let existingCode = null;
    for (const [code, entry] of Object.entries(db.shares || {})) {
      if (String(entry.ownerId) === String(userId) && String(entry.scopeLessonId) === String(lessonId || 'all')) {
        existingCode = code;
        break;
      }
    }

    const shareCode = existingCode || crypto.randomBytes(5).toString('hex');
    const cleanLessons = selectedLessons.map((l) => ({
      lesson_id: l.lesson_id,
      title: l.title,
      created_at: l.created_at,
      summary: l.summary || [],
      flashcards: l.flashcards || [],
      mcqs: l.mcqs || []
    }));

    db.shares[shareCode] = {
      shareCode,
      ownerId: String(userId),
      scopeLessonId: String(lessonId || 'all'),
      title: shareTitle,
      lessons: cleanLessons,
      flashcards: cleanLessons.flatMap((l) => l.flashcards),
      mcqs: cleanLessons.flatMap((l) => l.mcqs),
      created_at: db.shares[shareCode]?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    await writeDBInternal(db);
    return db.shares[shareCode];
  });
}

export async function getShareData(shareCode) {
  const db = await readDB();
  const entry = db.shares?.[String(shareCode)];
  if (!entry) return null;
  // Không trả về ownerId ra ngoài công khai
  return {
    shareCode: entry.shareCode,
    title: entry.title,
    lessons: entry.lessons || [],
    flashcards: entry.flashcards || [],
    mcqs: entry.mcqs || [],
    updated_at: entry.updated_at,
    readOnly: true
  };
}

function getDateKeyOffset(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function normalizeDateKey(input) {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  // Mặc định theo múi giờ Việt Nam (UTC+7)
  const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const yy = vnNow.getUTCFullYear();
  const mm = String(vnNow.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(vnNow.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Điểm danh chuỗi ngày học liên tiếp (Daily Streak) cho user.
 */
export async function recordDailyCheckin(userId, clientDateKey) {
  return runSerialized(async () => {
    const db = await readDBInternal();
    const key = String(userId);
    const user = db.users[key];
    if (!user) return null;

    const today = normalizeDateKey(clientDateKey);
    const yesterday = getDateKeyOffset(today, -1);
    const prev = user.streak && typeof user.streak === 'object'
      ? user.streak
      : { current: 0, best: 0, lastActiveDate: null, history: [] };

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
    const history = Array.from(historySet).sort().slice(-30);

    user.streak = {
      current,
      best,
      lastActiveDate: today,
      history
    };
    user.updated_at = new Date().toISOString();

    await writeDBInternal(db);
    return user.streak;
  });
}
