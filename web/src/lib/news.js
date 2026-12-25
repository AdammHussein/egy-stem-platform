import { useEffect, useRef } from "react";
import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, Timestamp, where } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { toMillis } from "./data";

// news/{kind}_{refId}: one record for a whole course when something new is there, so 200 students cost one write.
// kind: "live" | "session" | "video" | "file" | "quiz" | "task". Written by the staff pages as they save.
export const newsId = (kind, refId) => `${kind}_${refId}`;

/** Tells a course about something new. Never gets in the way of the save it follows. */
export const postNews = ({ courseId, kind, refId, sessionId = null, title, at = null, count = null, minutes = null, points = null, note = null }) =>
  setDoc(doc(db, "news", newsId(kind, refId)), {
    courseId, kind, refId, sessionId, title: String(title).slice(0, 140), at: at ? Timestamp.fromMillis(at) : null, count, minutes, points,
    note: note ? String(note).slice(0, 140) : null, by: auth.currentUser.uid, createdAt: serverTimestamp(),
  }).catch(() => {});

export const newsLink = (n) => (n.kind === "quiz" ? `/quiz/${n.refId}` : n.kind === "task" ? `/tasks/${n.refId}` : n.kind === "session" ? `/courses/${n.courseId}` : `/watch/${n.sessionId || n.refId}`);
export const newsOf = (courseId, max = 5) => query(collection(db, "news"), where("courseId", "==", courseId), orderBy("createdAt", "desc"), limit(max));

/** When, how many questions, how long, how many points: whatever this kind of news has. */
export function newsDetails(n, { t, fmtDate }) {
  return [
    n.at && t(`news.at.${n.kind}`, { date: fmtDate(n.at) }), n.count && t("quiz.count", { n: n.count }), n.minutes && t("common.minutes", { n: n.minutes }),
    n.points && t("news.points", { n: n.points }), n.note,
  ].filter(Boolean).join(" · ");
}

export const markNewsSeen = (uid) => setDoc(doc(db, "newsSeen", uid), { at: serverTimestamp() }).catch(() => {});

/** onNew(item) runs for each piece of news that arrives while the site is open. onLatest(ms): when the newest one came. */
export function useNewsListener(courseIds, { onNew, onLatest }) {
  const call = useRef({});
  useEffect(() => { call.current = { onNew, onLatest }; });
  const key = courseIds.join(",");
  useEffect(() => {
    if (!key) return undefined;
    const started = Date.now() - 5_000;
    const newest = {};
    const stops = key.split(",").map((id) => onSnapshot(newsOf(id), (snap) => {
      for (const c of snap.docChanges()) if (c.type !== "removed" && !snap.metadata.hasPendingWrites && toMillis(c.doc.data().createdAt) > started) call.current.onNew?.({ id: c.doc.id, ...c.doc.data() });
      newest[id] = toMillis(snap.docs[0]?.data().createdAt) || 0;
      call.current.onLatest?.(Math.max(...Object.values(newest)));
    }, () => {}));
    return () => stops.forEach((stop) => stop());
  }, [key]);
}
