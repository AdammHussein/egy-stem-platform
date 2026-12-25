import { doc, writeBatch } from "firebase/firestore";
import { db } from "../firebase/config";

// Short YouTube videos that go with a lecture: sessionExtras/{sessionId} = { courseId, items: [{ title, youtubeId }] }.
// Like the lecture itself they play only in the Windows player and the Android app.
export const MAX_EXTRAS = 5;
export const extrasOf = (sessionId) => doc(db, "sessionExtras", sessionId);

/** The lecture's own record keeps only how many there are, because everyone can read it. */
export async function saveExtras(session, items) {
  const batch = writeBatch(db);
  batch.set(extrasOf(session.id), { courseId: session.courseId, items });
  batch.update(doc(db, "sessions", session.id), { extras: items.length });
  await batch.commit();
}

/** "abc--x2" is the second extra video of lecture abc: the same link the apps already accept. */
export const extraLink = (sessionId, i) => `${sessionId}--x${i + 1}`;
export function splitExtra(id) {
  const m = /^(.+)--x([1-5])$/.exec(id || "");
  return m ? { sessionId: m[1], extra: Number(m[2]) - 1 } : { sessionId: id, extra: null };
}
