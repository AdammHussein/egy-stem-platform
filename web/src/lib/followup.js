import { collection, doc, getDoc, getDocs, query, serverTimestamp, updateDoc, where, writeBatch } from "firebase/firestore";
import { db } from "../firebase/config";
import { isEnrollmentActive, toMillis } from "./data";
import { studentRow } from "../../../shared/logic/followup.js";
import { earnedBadges, publicName } from "../../../shared/logic/badges.js";

const rowsOf = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

/** Pure: one follow-up row per active student, worked out from the course's own records. */
export function buildRows({ now, courseId, enrollments, sessions, tasks, progress, submissions, grades, users, activity, phones = [] }) {
  const videoIds = sessions.map((s) => s.videoId).filter(Boolean);
  const taskList = tasks.map((t) => ({ id: t.id, title: t.title, dueAt: toMillis(t.dueAt) }));
  const phoneOf = Object.fromEntries(phones.map((p) => [p.uid, p.whatsapp]));
  const by = (list, uid, key) => Object.fromEntries(list.filter((x) => x.uid === uid).map((x) => [x[key], x]));

  return enrollments.filter((e) => isEnrollmentActive(e, now)).map(({ uid, createdAt }) => {
    const progressByVideo = by(progress, uid, "videoId");
    const subsByTask = by(submissions, uid, "taskId");
    const gradesByTask = by(grades, uid, "taskId");
    const lastActiveAt = Math.max(
      toMillis(activity[uid]?.lastAt),
      ...Object.values(progressByVideo).map((p) => toMillis(p.updatedAt)),
      ...Object.values(subsByTask).map((s) => toMillis(s.submittedAt))
    ) || null;
    const { points } = earnedBadges({
      submissions: Object.values(subsByTask),
      grades: Object.values(gradesByTask),
      progress: Object.values(progressByVideo),
      days: activity[uid]?.days || [],
      courses: [{ courseId, videoIds, taskIds: tasks.map((t) => t.id) }],
    });
    return {
      uid,
      name: users[uid]?.name || uid.slice(0, 6),
      nickname: users[uid]?.leaderboardOptIn === true ? publicName(users[uid]) : null,
      points,
      lastActiveAt,
      whatsapp: phoneOf[uid] || null,
      locale: users[uid]?.locale || "ar",
      tasks: taskList,
      submittedIds: Object.keys(subsByTask),
      ...studentRow({
        now, enrolledAt: toMillis(createdAt) || null, lastActiveAt, videoIds, progressByVideo, tasks: taskList, subsByTask, gradesByTask,
      }),
    };
  });
}

/** Loads a course's follow-up table (course staff only) and refreshes the course's leaderboard and counts. */
export async function loadFollowUp(courseId) {
  const inCourse = (name, ...more) => getDocs(query(collection(db, name), where("courseId", "==", courseId), ...more)).then(rowsOf);
  const [enrollments, sessions, tasks, progress, submissions, grades, board, phones] = await Promise.all([
    inCourse("enrollments"), inCourse("sessions"), inCourse("tasks"), inCourse("progress"), inCourse("submissions"),
    inCourse("grades", where("published", "==", true)), inCourse("leaderboard"),
    inCourse("phones").catch(() => []), // refused when this instructor's messages are switched off
  ]);
  const uids = enrollments.filter((e) => isEnrollmentActive(e)).map((e) => e.uid);
  const each = async (name) => {
    const snaps = await Promise.all(uids.map((u) => getDoc(doc(db, name, u)).catch(() => null)));
    return Object.fromEntries(uids.map((u, i) => [u, snaps[i]?.data()]));
  };
  const [users, activity] = await Promise.all([each("users"), each("activity")]);
  const rows = buildRows({ now: Date.now(), courseId, enrollments, sessions, tasks, progress, submissions, grades, users, activity, phones });

  publish(courseId, rows, board).catch(() => {}); // the table is still right if this fails
  return rows;
}

async function publish(courseId, rows, board) {
  await updateDoc(doc(db, "courses", courseId), {
    stats: { students: rows.length, atRisk: rows.filter((r) => r.atRisk).length, computedAt: serverTimestamp() },
  });
  const shown = rows.filter((r) => r.nickname);
  const old = Object.fromEntries(board.map((b) => [b.uid, b]));
  const batch = writeBatch(db);
  for (const r of shown) {
    if (old[r.uid]?.points === r.points && old[r.uid]?.nickname === r.nickname) continue;
    batch.set(doc(db, "leaderboard", `${courseId}_${r.uid}`), {
      uid: r.uid, courseId, nickname: r.nickname, points: r.points, updatedAt: serverTimestamp(),
    });
  }
  board.filter((b) => !shown.some((r) => r.uid === b.uid)).forEach((b) => batch.delete(doc(db, "leaderboard", b.id)));
  await batch.commit();
}
