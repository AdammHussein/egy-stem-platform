import { collection, doc, getDoc, getDocs, query, serverTimestamp, writeBatch } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { toMillis } from "./data";
import { handoutsOf, removeHandouts } from "./handouts";

// What course staff delete waits here for 30 days, and an admin can put it back: trash/{id} holds the records themselves.
// Nothing runs on a server, so the 30 days are counted when an admin opens the bin.
export const KEEP_DAYS = 30;

/**
 * Deletes records by moving them to the bin. paths: the main one first. unlock: lectures that waited for this quiz.
 * news: ids of its news, which would lead nowhere.
 */
export async function moveToTrash({ kind, title, courseId, paths, unlock = [], news = [] }) {
  const found = (await Promise.all(paths.map((p, i) => getDoc(doc(db, p)).catch((err) => {
    if (i === 0 || err.code !== "permission-denied") throw err;
    return null; // the rules refuse a record that doesn't exist, such as the link of a lecture without one
  })))).filter((s) => s?.exists());
  if (!found.length) return;
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "trash")), {
    kind, title: String(title || "").slice(0, 200), courseId, items: found.map((s) => ({ path: s.ref.path, data: s.data() })), unlock, by: auth.currentUser.uid, deletedAt: serverTimestamp(),
  });
  for (const s of unlock) batch.update(doc(db, "sessions", s), { needsQuiz: null });
  for (const s of found) batch.delete(s.ref);
  for (const id of news) batch.delete(doc(db, "news", id));
  await batch.commit();
}

/** Puts everything back where it was. Safe to run twice. */
export async function restore(entry) {
  const write = (batch, { path, data }) => batch.set(doc(db, path), path.startsWith("quizzes/") ? { ...data, updatedAt: serverTimestamp() } : data);
  const [main, ...rest] = entry.items;
  const first = writeBatch(db); // the rules check the others against it
  write(first, main);
  await first.commit();
  const batch = writeBatch(db);
  rest.forEach((x) => write(batch, x));
  for (const id of entry.unlock || []) {
    const s = await getDoc(doc(db, "sessions", id));
    if (s.exists() && !s.data().needsQuiz) batch.update(s.ref, { needsQuiz: main.path.split("/")[1] });
  }
  batch.delete(doc(db, "trash", entry.id));
  await batch.commit();
}

/** Deletes it for good, with a lecture's handouts, which stayed where they were until now. */
export async function purge(entry) {
  const [name, id] = entry.items[0].path.split("/");
  if (name === "sessions") {
    const session = { id, courseId: entry.courseId };
    const files = (await getDocs(handoutsOf(session))).docs.map((d) => ({ id: d.id, ...d.data() }));
    if (files.length) await removeHandouts(session, files, false);
  }
  const batch = writeBatch(db);
  batch.delete(doc(db, "trash", entry.id));
  await batch.commit();
}

export const expired = (entry, now = Date.now()) => toMillis(entry.deletedAt) < now - KEEP_DAYS * 86_400_000;
export const daysLeft = (entry, now = Date.now()) => Math.max(0, Math.ceil((toMillis(entry.deletedAt) + KEEP_DAYS * 86_400_000 - now) / 86_400_000));

// ---- Backup ----
// Files (handouts, handed-in work, certificates) are left out: they would make it hundreds of megabytes.
const COLLECTIONS = [
  "users", "roles", "studentInfo", "contacts", "loginEmails", "studentIds", "counters", "phones", "mentoring", "consents", "courses", "sessions", "liveLinks", "sessionExtras", "videos", "courseMaterials", "handouts",
  "enrollments", "enrollmentRequests", "tasks", "submissions", "grades", "quizzes", "quizQuestions", "quizKeys", "quizAttempts", "quizPasses", "attendance", "attendanceMarks", "courseScores", "progress",
  "activity", "certificates", "applications", "feedback", "announcements", "messages", "templates", "sendLog", "followUps", "trash",
];
/** Dates become { "$time": ms }, so nothing is lost in the file. */
export function plain(v) {
  if (v === null || typeof v !== "object") return v;
  if (typeof v.toMillis === "function") return { $time: v.toMillis() };
  if (Array.isArray(v)) return v.map(plain);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
}

/** Every record an admin can read, as one JSON text. onStep(done, all). */
export async function makeBackup(onStep = () => {}) {
  const out = { site: "EGY STEM", madeAt: new Date().toISOString(), files: "not included", missing: [], data: {} };
  let records = 0;
  for (const [i, name] of COLLECTIONS.entries()) {
    try {
      const snap = await getDocs(query(collection(db, name)));
      out.data[name] = Object.fromEntries(snap.docs.map((d) => [d.id, plain(d.data())]));
      records += snap.size;
    } catch {
      out.missing.push(name);
    }
    onStep(i + 1, COLLECTIONS.length);
  }
  return { text: JSON.stringify(out), records, missing: out.missing };
}
