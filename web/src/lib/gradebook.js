import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase/config";
import { isEnrollmentActive, toMillis } from "./data";
import { attendanceStatus, courseScore, modeOf, scoringOf, taskSlots } from "../../../shared/logic/score.js";

const rowsOf = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
const by = (list, key) => Object.fromEntries(list.map((x) => [x[key], x]));
const find = (name, ...filters) => getDocs(query(collection(db, name), ...filters)).then(rowsOf);
const sorted = (sessions) => sessions.sort((a, b) => (a.order || 0) - (b.order || 0));

/** Pure: one student's attendance for each session, and their score. */
export function studentBook({ course, enrollment, tasks, sessions, attendance, marks, progress, grades, manual, now = Date.now() }) {
  const scoring = scoringOf(course);
  const seen = by(attendance, "sessionId");
  const marked = by(marks, "sessionId");
  const videos = by(progress, "videoId");
  const cells = sessions.map((session) => {
    const facts = {
      liveAt: toMillis(session.liveAt) || null,
      durationMin: Number(session.liveDurationMin) || 120,
      minutes: seen[session.id] ? seen[session.id].minutes || 0 : null,
      now,
    };
    const p = session.videoId ? videos[session.videoId] : null;
    const watched = p?.duration > 0 ? { pct: Math.min(100, Math.round((p.watchedSeconds / p.duration) * 100)), minutes: Math.round(p.watchedSeconds / 60) } : null;
    const mark = marked[session.id]?.status || null;
    return { session, mark, minutes: facts.minutes, durationMin: facts.durationMin, seen: seen[session.id] || null, watched, status: attendanceStatus({ ...facts, mark }), auto: attendanceStatus(facts) };
  });
  const mode = modeOf(enrollment, manual);
  const slots = taskSlots(tasks, scoring.tasks.length);
  return { cells, manual, grades, mode, score: courseScore({ scoring, statuses: cells.map((c) => c.status), grades, manual, mode, slots }) };
}

/** Course staff: every active student's records, read once. Turn it into rows with bookRows(). ended: students whose time in the course is over too. */
export async function loadCourseBook(courseId, { ended = false } = {}) {
  const here = where("courseId", "==", courseId);
  const [enrollments, tasks, sessions, attendance, marks, progress, grades, manual] = await Promise.all([
    find("enrollments", here), find("tasks", here), find("sessions", here), find("attendance", here), find("attendanceMarks", here), find("progress", here),
    find("grades", here, where("published", "==", true)), find("courseScores", here),
  ]);
  const active = enrollments.filter((e) => (ended ? e.active : isEnrollmentActive(e)));
  const uids = active.map((e) => e.uid);
  const users = await Promise.all(uids.map((u) => getDoc(doc(db, "users", u)).catch(() => null)));
  const students = active.map((enrollment, i) => ({ uid: enrollment.uid, enrollment, name: users[i]?.data()?.name || enrollment.uid.slice(0, 6) })).sort((a, b) => a.name.localeCompare(b.name));
  return { students, tasks, sessions: sorted(sessions), attendance, marks, progress, grades, manual };
}

export function bookRows(book, course) {
  const now = Date.now();
  const mine = (list, uid) => list.filter((x) => x.uid === uid);
  return book.students.map((s) => ({
    ...s,
    ...studentBook({
      course, now, enrollment: s.enrollment, tasks: book.tasks, sessions: book.sessions, attendance: mine(book.attendance, s.uid), marks: mine(book.marks, s.uid),
      progress: mine(book.progress, s.uid), grades: mine(book.grades, s.uid), manual: mine(book.manual, s.uid)[0] || null,
    }),
  }));
}

/**
 * One student in one course, with published scores only: what the student and their mentor may see.
 * A mentor whose grades or attendance switch is off asks only for the other half.
 */
export async function loadStudentBook(courseId, uid, { showGrades = true, showAttendance = true } = {}) {
  const only = (allowed, read) => (allowed ? read() : []);
  const both = [where("courseId", "==", courseId), where("uid", "==", uid)];
  const published = where("published", "==", true);
  const [course, enrollment, tasks, sessions, attendance, marks, progress, grades, manual] = await Promise.all([
    getDoc(doc(db, "courses", courseId)).then((s) => s.data() || null, () => null),
    getDoc(doc(db, "enrollments", `${uid}_${courseId}`)).then((s) => s.data() || null, () => null),
    only(showGrades, () => find("tasks", where("courseId", "==", courseId))),
    find("sessions", where("courseId", "==", courseId)), only(showAttendance, () => find("attendance", ...both)),
    only(showAttendance, () => find("attendanceMarks", ...both)), find("progress", ...both),
    only(showGrades, () => find("grades", ...both, published)), only(showGrades, () => find("courseScores", ...both, published)),
  ]);
  return { course, ...studentBook({ course, enrollment, tasks, sessions: sorted(sessions), attendance, marks, progress, grades, manual: manual[0] || null }) };
}
