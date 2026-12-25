import { Fragment, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { collection, query, where } from "firebase/firestore";
import { MessageCircle, Pencil } from "lucide-react";
import { db } from "../../firebase/config";
import { useAuth } from "../../auth/AuthProvider";
import { useI18n } from "../../i18n/I18nProvider";
import { whatsappLink } from "../../lib/data";
import { loadStudentFile } from "../../lib/studentFile";
import { useLive } from "../../lib/useFirestore";
import { useNow } from "../../lib/useNow";
import CourseReport, { Total } from "../../components/CourseReport";
import QuizResults from "../../components/QuizResults";
import FollowUps from "../../components/FollowUps";
import ParentReport from "../../components/ParentReport";
import RemindButton from "../../components/RemindButton";
import { Empty, Notice, PageSkeleton, Pill } from "../../components/ui";

const TONES = { late: "bad", toGrade: "warn", draft: "info", published: "ok", open: "" };

function Course({ s, x }) {
  const { t, L, fmtDate } = useI18n();
  const now = useNow();
  return (
    <section className="panel stack" aria-label={L(x.course.title)}>
      <div className="row-between"><h2><Link to={`/teach/${x.course.id}`}>{L(x.course.title)}</Link></h2><Total score={x.book.score} /></div>
      <ParentReport student={s} parent={s.parent} courseId={x.course.id} courseTitle={x.course.title} cells={x.book.cells} tasks={x.tasks} quizzes={x.quizzes} score={x.book.score} />
      <div className="file-grid">
        <div className="stack" style={{ gap: 10 }}>
          <div className="row-between"><h3>{t("mentor.tasks")}</h3>{s.whatsapp && <RemindButton student={s} courseId={x.course.id} courseTitle={x.course.title} tasks={x.tasks} submittedIds={x.submittedIds} now={now} />}</div>
          {x.tasks.length === 0 ? <p className="small muted">{t("course.noTasks")}</p> : (
            <ul className="mentor-tasks">
              {x.tasks.map((k) => (
                <li key={k.id} className="row-between">
                  <span className="stack" style={{ gap: 2 }}>
                    <strong><bdi>{k.title}</bdi></strong>
                    <span className="row"><Pill tone={TONES[k.state]} icon={false}>{t(k.state === "toGrade" ? "board.toGrade" : `mentor.state.${k.state}`)}</Pill><span className="tiny muted">{k.submittedAt ? fmtDate(new Date(k.submittedAt)) : t("course.due", { date: fmtDate(new Date(k.dueAt), { dateStyle: "medium" }) })}</span></span>
                  </span>
                  {k.state === "toGrade" || k.state === "draft"
                    ? <Link className={`btn sm ${k.state === "toGrade" ? "primary" : "secondary"}`} to={`/teach/${x.course.id}?tab=grading&task=${k.id}&student=${s.uid}`}>{t(k.state === "toGrade" ? "mentor.correct" : "files.open")}</Link>
                    : k.grade && <span className="num" dir="ltr">{k.grade.score} / {k.grade.maxScore}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="stack" style={{ gap: 10 }}><h3>{t("quiz.tab")}</h3><QuizResults quizzes={x.quizzes} /><FollowUps uid={s.uid} courseId={x.course.id} /></div>
      </div>
      <CourseReport book={x.book} />
    </section>
  );
}

/** One student on one page: requests, tasks, quizzes, attendance and scores. Instructors see only the courses they teach. */
export default function StudentFile() {
  const { uid } = useParams();
  const { t, L, fmtDate } = useI18n();
  const { user, isAdmin } = useAuth();
  const courses = useLive(isAdmin ? collection(db, "courses") : query(collection(db, "courses"), where("instructorIds", "array-contains", user.uid)), isAdmin ? "a-courses" : `t-courses-${user.uid}`);
  const [file, setFile] = useState({ uid: "", data: null });
  const ready = Boolean(courses.data);
  useEffect(() => {
    if (!ready) return undefined;
    let live = true;
    loadStudentFile(uid, courses.data, isAdmin).then((data) => live && setFile({ uid, data }), () => live && setFile({ uid, data: "error" }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, ready, isAdmin]);
  if (file.uid !== uid) return <PageSkeleton />;
  const s = file.data;
  if (s === "error") return <div className="container page"><Notice tone="bad">{t("err.generic")}</Notice></div>;
  if (!s) return <div className="container page"><Empty>{t("common.notFound")}</Empty></div>;
  const n = (state) => s.courses.reduce((a, x) => a + x.tasks.filter((k) => k.state === state).length, 0);
  const facts = [
    ["toGrade", n("toGrade")], ["late", n("late")], ["missedQuiz", s.courses.reduce((a, x) => a + x.quizzes.filter((q) => q.state === "missed").length, 0)],
    ["absent", s.courses.reduce((a, x) => a + x.book.cells.filter((c) => c.status === "absent").length, 0)],
  ];
  const title = (id) => L(courses.data.find((c) => c.id === id)?.title) || id;
  return (
    <div className="container wide page stack" style={{ gap: 20 }}>
      <header className="hello board">
        <div className="stack" style={{ gap: 10, justifyItems: "start" }}>
          <h1><bdi>{s.name}</bdi></h1>
          <p>{[s.nameAr, s.code, s.ageGroup, s.info?.gradeLevel, s.info?.school].filter(Boolean).map((v, i) => <Fragment key={i}>{i > 0 && " · "}<bdi>{v}</bdi></Fragment>)}</p>
          <div className="row">
            {s.whatsapp && <a className="btn on-board sm" href={whatsappLink(s.whatsapp)} target="_blank" rel="noreferrer"><MessageCircle aria-hidden="true" /><span dir="ltr">{s.whatsapp}</span></a>}
            {isAdmin && <Link className="btn on-board sm" to={`/admin/students?q=${encodeURIComponent(s.code || s.name)}`}><Pencil aria-hidden="true" />{t("board.account")}</Link>}
          </div>
        </div>
        <dl className="hello-stats">{facts.map(([k, v]) => <div key={k}><dt>{t(`board.${k}`)}</dt><dd className="num">{v}</dd></div>)}</dl>
      </header>
      {s.requests.map((r) => (
        <Notice key={r.id} action={<Link className="btn primary sm" to="/admin/students">{t("files.open")}</Link>}>{t("board.asked", { what: title(r.courseId), date: fmtDate(r.createdAt, { dateStyle: "medium" }) })}</Notice>
      ))}
      {isAdmin && s.ageGroup !== "18+" && s.consent?.status !== "verified" && (
        <Notice tone="warn" action={s.consent && <Link className="btn primary sm" to="/admin/students">{t("files.open")}</Link>}>{t(s.consent ? "board.consentWaits" : "board.noConsent")}</Notice>
      )}
      {s.courses.length === 0 ? <Empty>{t(isAdmin ? "board.noCourse" : "board.notYours")}</Empty> : s.courses.map((x) => <Course key={x.course.id} s={s} x={x} />)}
    </div>
  );
}
