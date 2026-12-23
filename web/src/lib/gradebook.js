import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase/config";
import { isEnrollmentActive, toMillis } from "./data";
import { attendanceStatus, courseScore, scoringOf } from "../../../shared/logic/score.js";

const rowsOf = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
const by = (list, key) => Object.fromEntries(list.map((x) => [x[key], x]));
const find = (name, ...filters) => getDocs(query(collection(db, name), ...filters)).then(rowsOf);
const sorted = (sessions) => sessions.sort((a, b) => (a.order || 0) - (b.order || 0));

/** Pure: one student's attendance for each session, and their score. */
export function studentBook({ course, sessions, attendance, marks, progress, grades, manual, now = Date.now() }) {
  const seen = by(attendance, "sessionId");
  const marked = by(marks, "sessionId");
  const videos = by(progress, "videoId");
  const cells = sessions.map((session) => {
    const facts = {
      liveAt: toMillis(session.liveAt) || null,
      durationMin: Number(session.liveDurationMin) || 120,
      minutes: seen[session.id] ? seen[session.id].minutes || 0 : null,
      watched: Boolean(session.videoId) && videos[session.videoId]?.completed === true,
      now,
    };
    const mark = marked[session.id]?.status || null;
    return { session, mark, minutes: facts.minutes, status: attendanceStatus({ ...facts, mark }), auto: attendanceStatus(facts) };
  });
  return { cells, manual, grades, score: courseScore({ scoring: scoringOf(course), statuses: cells.map((c) => c.status), grades, manual }) };
}

/** Course staff: every active student's records, read once. Turn it into rows with bookRows(). */
export async function loadCourseBook(courseId) {
  const here = where("courseId", "==", courseId);
  const [enrollments, sessions, attendance, marks, progress, grades, manual] = await Promise.all([
    find("enrollments", here), find("sessions", here), find("attendance", here), find("attendanceMarks", here), find("progress", here),
    find("grades", here, where("published", "==", true)), find("courseScores", here),
  ]);
  const uids = enrollments.filter((e) => isEnrollmentActive(e)).map((e) => e.uid);
  const users = await Promise.all(uids.map((u) => getDoc(doc(db, "users", u)).catch(() => null)));
  const students = uids.map((uid, i) => ({ uid, name: users[i]?.data()?.name || uid.slice(0, 6) })).sort((a, b) => a.name.localeCompare(b.name));
  return { students, sessions: sorted(sessions), attendance, marks, progress, grades, manual };
}

export function bookRows(book, course) {
  const now = Date.now();
  const mine = (list, uid) => list.filter((x) => x.uid === uid);
  return book.students.map((s) => ({
    ...s,
    ...studentBook({
      course, now, sessions: book.sessions, attendance: mine(book.attendance, s.uid), marks: mine(book.marks, s.uid),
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
  const [course, sessions, attendance, marks, progress, grades, manual] = await Promise.all([
    getDoc(doc(db, "courses", courseId)).then((s) => s.data() || null, () => null),
    find("sessions", where("courseId", "==", courseId)), only(showAttendance, () => find("attendance", ...both)),
    only(showAttendance, () => find("attendanceMarks", ...both)), find("progress", ...both),
    only(showGrades, () => find("grades", ...both, published)), only(showGrades, () => find("courseScores", ...both, published)),
  ]);
  return { course, ...studentBook({ course, sessions: sorted(sessions), attendance, marks, progress, grades, manual: manual[0] || null }) };
}
