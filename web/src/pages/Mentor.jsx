import { useEffect, useRef, useState } from "react";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { MessageCircle, Users } from "lucide-react";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { useNow } from "../lib/useNow";
import { isEnrollmentActive, toMillis, whatsappLink } from "../lib/data";
import { loadStudentBook } from "../lib/gradebook";
import { loadQuizzes } from "../lib/studentFile";
import { byNeed, taskState } from "../../../shared/logic/mentor.js";
import { quizPoints } from "../../../shared/logic/quizImport.js";
import { scoringOf } from "../../../shared/logic/score.js";
import { Button, Empty, Notice, PageSkeleton, Pill, Skeleton } from "../components/ui";
import CourseReport, { Total } from "../components/CourseReport";
import MentorAssistant from "../components/MentorAssistant";
import FollowUps from "../components/FollowUps";
import ParentReport from "../components/ParentReport";
import QuizResults from "../components/QuizResults";
import { MentorAttendance, MentorScores } from "../components/MentorScores";
import RemindButton from "../components/RemindButton";
import { GradeForm } from "./teach/GradingTab";

const keyOf = (s) => `${s.uid}-${s.courseId}`;
const TONES = { late: "bad", toGrade: "warn", in: "info", draft: "info", published: "ok", open: "" };

/** One student in one course, with only what this mentor may see. null = not in the course any more. */
async function loadStudent({ uid, courseId }, { showGrades, showAttendance, talks, corrects }) {
  const enrollment = await getDoc(doc(db, "enrollments", `${uid}_${courseId}`));
  if (!isEnrollmentActive(enrollment.data())) return null;
  const inCourse = (allowed, name, ...more) => (allowed ? getDocs(query(collection(db, name), where("courseId", "==", courseId), ...more)).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() }))) : []);
  const theirs = where("uid", "==", uid);
  const [user, contact, code, book, tasks, submissions, drafts, quizzes, scores] = await Promise.all([
    getDoc(doc(db, "users", uid)), talks ? getDoc(doc(db, "contacts", uid)) : null, getDoc(doc(db, "studentIds", uid)),
    loadStudentBook(courseId, uid, { showGrades, showAttendance }), inCourse(talks || corrects, "tasks"), inCourse(talks || corrects, "submissions", theirs), inCourse(corrects, "grades", theirs, where("published", "==", false)),
    showGrades ? loadQuizzes(uid, courseId, { keys: corrects }).catch(() => []) : [],
    corrects ? getDocs(query(collection(db, "courseScores"), where("courseId", "==", courseId), theirs)).then((s) => s.docs[0]?.data() || null) : null,
  ]);
  const { quizPoints: each } = scoringOf(book.course);
  for (const q of quizzes) if (q.slot && q.count && typeof q.right === "number") q.points = quizPoints(q.right, q.count, each);
  const count = (...states) => book.cells.filter((c) => states.includes(c.status)).length;
  const title = book.course?.title;
  return {
    uid, courseId, name: user.data()?.name || uid.slice(0, 6), locale: user.data()?.locale || "ar", code: code.data()?.code || "", whatsapp: contact?.data()?.whatsapp || null, book,
    courseTitle: title, quizzes, scores, submittedIds: submissions.map((x) => x.taskId),
    attendance: showAttendance ? { came: count("present", "partial"), missed: count("absent", "recording") } : null,
    score: showGrades && showAttendance ? { total: book.score.total, max: book.score.max } : null,
    tasks: tasks.map((x) => {
      const submission = submissions.find((y) => y.taskId === x.id);
      const grade = [...book.grades, ...drafts].find((g) => g.taskId === x.id);
      const facts = { dueAt: toMillis(x.dueAt), submittedAt: toMillis(submission?.submittedAt) || null };
      const state = taskState({ ...facts, grade: submission?.status === "graded" ? { published: true } : grade && { published: grade.published, updatedAt: toMillis(grade.updatedAt) }, now: Date.now() });
      // Without the correcting switch a mentor can't see drafts, so handed in is all that can be said.
      return { id: x.id, title: x.title, ...facts, state: !corrects && submission && state !== "published" ? "in" : state, task: x, submission, grade };
    }).sort((a, b) => a.dueAt - b.dueAt),
  };
}

function Task({ x, uid, onSaved }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const canCorrect = x.submission && ["toGrade", "draft"].includes(x.state);
  return (
    <li>
      <div className="row-between">
        <span className="stack" style={{ gap: 2 }}><strong dir="auto">{x.title}</strong><span><Pill tone={TONES[x.state]} icon={false}>{t(`mentor.state.${x.state}`)}</Pill></span></span>
        {canCorrect && <Button size="sm" variant={x.state === "toGrade" ? "primary" : "secondary"} aria-expanded={open} onClick={() => setOpen(!open)}>{t(open ? "files.close" : x.state === "draft" ? "teach.edit" : "mentor.correct")}</Button>}
        {x.state === "published" && x.grade && <span className="num" dir="ltr">{x.grade.score} / {x.grade.maxScore}</span>}
      </div>
      {open && canCorrect && <div style={{ paddingBlockStart: 14 }}><GradeForm asMentor task={x.task} uid={uid} submission={x.submission} grade={x.grade} onSaved={() => { setOpen(false); onSaved(); }} /></div>}
    </li>
  );
}

/** One student given to this mentor: their tasks, attendance and published scores. */
function Student({ s, now, onSaved }) {
  const { t, L } = useI18n();
  const { can } = useAuth();
  const [showGrades, showAttendance] = [can("grades"), can("attendance")];
  const [seen, setSeen] = useState(false); // notes are read once the student is opened
  const waiting = s.tasks.filter((x) => x.state === "toGrade").length;
  const late = s.tasks.filter((x) => x.state === "late").length;
  return (
    <details className="panel mentee" id={keyOf(s)} onToggle={(e) => e.currentTarget.open && setSeen(true)}>
      <summary>
        <span className="stack" style={{ gap: 2 }}>
          <strong dir="auto">{s.name}</strong>
          <span className="tiny muted">{s.code && <><bdi className="num">{s.code}</bdi> · </>}{L(s.courseTitle) || s.courseId}{s.attendance && <> · {t("mentor.summary", s.attendance)}</>}</span>
        </span>
        <span className="row">
          {waiting > 0 && <Pill tone="warn" icon={false}>{t("mentor.ai.toGrade", { n: waiting })}</Pill>}
          {late > 0 && <Pill tone="bad" icon={false}>{t("mentor.ai.late", { n: late })}</Pill>}
          {s.score && <Total score={s.book.score} />}
        </span>
      </summary>
      <div className="stack" style={{ paddingBlockStart: 16 }}>
        {s.whatsapp && (
          <div className="row"><RemindButton student={s} courseId={s.courseId} courseTitle={s.courseTitle} tasks={s.tasks} submittedIds={s.submittedIds} now={now} /><a className="btn ghost sm" href={whatsappLink(s.whatsapp)} target="_blank" rel="noreferrer"><MessageCircle aria-hidden="true" /><span dir="ltr">{s.whatsapp}</span></a></div>
        )}
        <ParentReport student={s} courseId={s.courseId} courseTitle={s.courseTitle} cells={showAttendance ? s.book.cells : null} tasks={s.tasks} quizzes={s.quizzes} score={s.score} />
        {seen && <FollowUps uid={s.uid} courseId={s.courseId} />}
        {s.tasks.length > 0 && <><h3 className="small">{t("mentor.tasks")}</h3><ul className="mentor-tasks">{s.tasks.map((x) => <Task key={x.id} x={x} uid={s.uid} onSaved={onSaved} />)}</ul></>}
        {s.quizzes.length > 0 && <><h3 className="small">{t("quiz.tab")}</h3><QuizResults quizzes={s.quizzes} /></>}
        {can("correct") && showAttendance && s.book.cells.length > 0 && <details className="sub"><summary>{t("mentor.fixAttendance")}</summary><MentorAttendance s={s} onSaved={onSaved} /></details>}
        {can("correct") && showGrades && <details className="sub"><summary>{t("mentor.fixScores")}</summary><MentorScores key={JSON.stringify(s.scores?.quizzes || 0)} s={s} onSaved={onSaved} /></details>}
        <CourseReport book={s.book} showGrades={showGrades} showAttendance={showAttendance} />
      </div>
    </details>
  );
}

export default function Mentor() {
  const { t } = useI18n();
  const { user, can } = useAuth();
  const now = useNow();
  const mine = useLive(query(collection(db, "mentoring"), where("mentorUids", "array-contains", user.uid)), `mentees-${user.uid}`);
  const pairs = (mine.data || []).flatMap((m) => Object.entries(m.mentors).filter(([, uid]) => uid === user.uid).map(([courseId]) => ({ uid: m.id, courseId })));
  const [order, setOrder] = useState(null);
  const [only, setOnly] = useState("");
  const [loaded, setLoaded] = useState({}); // key -> student | null | "error"
  const may = { showGrades: can("grades"), showAttendance: can("attendance"), talks: can("messages"), corrects: can("correct") };
  const wanted = JSON.stringify([pairs, may]);
  const latest = useRef("");
  const load = (p) => loadStudent(p, may).catch(() => "error").then((s) => latest.current === wanted && setLoaded((x) => ({ ...x, [keyOf(p)]: s })));
  useEffect(() => {
    latest.current = wanted;
    JSON.parse(wanted)[0].forEach(load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  if (mine.loading) return <PageSkeleton />;
  const students = pairs.map((p) => loaded[keyOf(p)]).filter((s) => s && s !== "error").map((s) => ({ ...s, course: s.courseTitle?.en || s.courseTitle?.ar || s.courseId }));
  const ready = pairs.every((p) => keyOf(p) in loaded);
  // Put in order once, so nobody moves while the mentor is working through the list.
  if (ready && pairs.length && (!order || order.wanted !== wanted)) setOrder({ wanted, keys: [...students].sort(byNeed).map(keyOf) });
  const place = (p) => { const i = order?.keys.indexOf(keyOf(p)) ?? -1; return i < 0 ? 1e6 : i; };
  // The page's tiles: how many of each, and pressing one shows only those students.
  const has = (s) => ({ toGrade: s.tasks.filter((x) => x.state === "toGrade").length, late: s.tasks.filter((x) => x.state === "late").length, missedQuiz: s.quizzes.filter((q) => q.state === "missed").length, openQuiz: s.quizzes.filter((q) => q.state === "open").length, absent: s.attendance?.missed || 0 });
  const tiles = ["toGrade", "late", "openQuiz", "missedQuiz", "absent"].map((k) => [k, students.reduce((n, s) => n + has(s)[k], 0)]);
  const show = (s) => {
    setOnly("");
    requestAnimationFrame(() => reveal(s));
  };
  const reveal = (s) => {
    const el = document.getElementById(keyOf(s));
    if (!el) return;
    el.open = true;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <div className="container page">
      <div className="page-head"><h1>{t("mentor.title")}</h1></div>
      {pairs.length === 0 ? <Empty icon={Users}>{t("mentor.none")}</Empty> : (
        <div className="stack">
          {ready && students.length > 0 && (
            <ul className="board-tiles">
              {tiles.map(([k, n]) => <li key={k}><button type="button" className={`board-tile ${n ? "waits" : ""}`} aria-pressed={only === k} disabled={!n} onClick={() => setOnly(only === k ? "" : k)}><strong className="num">{n}</strong><span>{t(`board.${k}`)}</span></button></li>)}
            </ul>
          )}
          {[...pairs].sort((a, b) => place(a) - place(b)).map((p) => {
            const s = loaded[keyOf(p)];
            if (s === undefined) return <Skeleton key={keyOf(p)} h={72} />;
            if (s === null || (only && s !== "error" && !has(s)[only])) return null;
            if (s === "error") return <Notice key={keyOf(p)} tone="bad">{t("err.generic")}</Notice>;
            return <Student key={keyOf(p)} s={s} now={now} onSaved={() => load(p)} />;
          })}
        </div>
      )}
      {ready && students.length > 0 && <MentorAssistant students={students} now={now} onOpen={show} />}
    </div>
  );
}
