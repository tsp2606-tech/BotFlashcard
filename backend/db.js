import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_FILE = path.join(__dirname, 'data', 'study_database.json');

async function ensureDB() {
  await fs.mkdir(path.dirname(DB_FILE), { recursive: true });
  try {
    await fs.access(DB_FILE);
  } catch {
    await fs.writeFile(DB_FILE, JSON.stringify({ users: {} }, null, 2), 'utf-8');
  }
}

export async function readDB() {
  await ensureDB();
  const raw = await fs.readFile(DB_FILE, 'utf-8');
  try {
    return JSON.parse(raw);
  } catch {
    return { users: {} };
  }
}

export async function writeDB(data) {
  await ensureDB();
  await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

export async function getUserData(userId) {
  const db = await readDB();
  return db.users[String(userId)] || null;
}

export async function saveUserData(userId, userObj) {
  const db = await readDB();
  db.users[String(userId)] = {
    ...userObj,
    updated_at: new Date().toISOString()
  };
  await writeDB(db);
  return db.users[String(userId)];
}

export async function appendStudyMaterial(userId, newLesson) {
  const db = await readDB();
  const key = String(userId);
  if (!db.users[key]) {
    db.users[key] = {
      userId: key,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      lessons: [],
      allFlashcards: [],
      allMCQs: []
    };
  }

  const user = db.users[key];
  user.lessons.push(newLesson);

  if (Array.isArray(newLesson.flashcards)) {
    user.allFlashcards.push(...newLesson.flashcards);
  }
  if (Array.isArray(newLesson.mcqs)) {
    user.allMCQs.push(...newLesson.mcqs);
  }
  user.updated_at = new Date().toISOString();

  await writeDB(db);
  return user;
}

export async function deleteUserData(userId) {
  const db = await readDB();
  const key = String(userId);
  if (db.users[key]) {
    delete db.users[key];
    await writeDB(db);
    return true;
  }
  return false;
}
