import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { collection, doc, query, where } from "firebase/firestore";
import { ArrowLeft, ArrowRight, Play } from "lucide-react";
import { db } from "../firebase/config";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { Empty, PageSkeleton } from "../components/ui";
import SessionPlayer from "../components/SessionPlayer";
import Assistant from "../components/Assistant";
import Comments from "../components/Comments";
import { Handouts } from "../components/Handouts";
import { useGate } from "../lib/gate";
import { useCourseData } from "../lib/course";
import { extraLink, extrasOf } from "../lib/extras";
import { openInPlayer, protectedApp } from "../lib/desktop";
import { useAuth } from "../auth/AuthProvider";
import { useNow } from "../lib/useNow";
import { CourseLinks, QuizRow, TaskRow } from "../components/CourseRows";

/** Everything that goes with one lecture: extra videos, handouts, tasks and quizzes. A part with nothing in it doesn't show. */
function LectureParts({ session: s, enrolled, tasks, subs, grades, extras, playing, onPlay }) {
  const { t } = useI18n();
  const { user, isStaff } = useAuth();
  const now = useNow(60_000);
  const quizzes = useLive(query(collection(db, "quizzes"), where("courseId", "==", s.courseId), where("published", "==", true)), `quizzes-${s.courseId}`);
  const tries = useLive(enrolled ? query(collection(db, "quizAttempts"), where("uid", "==", user.uid), where("courseId", "==", s.courseId)) : null, enrolled ? `tries-${user.uid}-${s.courseId}` : null);
  const myTasks = (tasks.data || []).filter((x) => x.sessionId === s.id);
  const myQuizzes = (quizzes.data || []).filter((q) => q.sessionId === s.id);
  const by = (list) => Object.fromEntries((list || []).map((x) => [x.taskId, x]));
  const [handed, graded] = [by(subs.data), by(grades.data)];
  const part = (id, title, children) => (
    <section aria-labelledby={`${id}-h`}><h2 id={`${id}-h`} style={{ fontSize: "1.125rem", marginBlockEnd: 10 }}>{title}</h2><div className="panel flush">{children}</div></section>
  );
  return (
    <>
      {extras.length > 0 && part("extras", t("extras.title"), extras.map((x, i) => (
        <button key={i} type="button" className="task-row" aria-pressed={playing === i} onClick={() => onPlay(playing === i ? null : i)}>
          <strong dir="auto">{x.title}</strong><Play aria-hidden="true" />
        </button>
      )))}
      <Handouts key={`files-${s.id}`} session={s} />
      {myTasks.length > 0 && part("tasks", t("course.tasks"), myTasks.map((x) => <TaskRow key={x.id} task={x} submission={handed[x.id]} grade={graded[x.id]} />))}
      {myQuizzes.length > 0 && part("quizzes", t("quiz.tab"), myQuizzes.map((q) => <QuizRow key={q.id} quiz={q} attempt={(tries.data || []).find((a) => a.quizId === q.id)} now={now} />))}
      {isStaff && <p className="small"><Link className="link" to={`/teach/${s.courseId}?tab=sessions`}>{t("lecture.edit")}</Link></p>}
    </>
  );
}

function Watch() {
  const { sessionId } = useParams();
  const { t } = useI18n();
  const session = useLive(doc(db, "sessions", sessionId), `session-${sessionId}`);
  const s = session.data;
  const courseId = s?.courseId || null;
  const { course, sessions, enrolled, canSee, tasks, subs, grades } = useCourseData(courseId);
  const gate = useGate(s, enrolled);
  const open = Boolean(s && canSee && !gate.loading && !gate.quizId);
  const extras = useLive(open && s.extras ? extrasOf(s.id) : null, open && s.extras ? `extras-${s.id}` : null).data?.items || [];
  const [picked, setPicked] = useState({ id: null, i: null });
  const extra = picked.id === sessionId ? picked.i : null; // another lecture starts from its own video

  if (session.loading) return <PageSkeleton />;
  if (!s) return <div className="container page"><Empty>{t("common.notFound")}</Empty></div>;

  const list = sessions.data || [];
  const playExtra = (i) => {
    setPicked({ id: sessionId, i });
    if (i !== null && !protectedApp) openInPlayer(extraLink(s.id, i));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const next = list.slice(list.findIndex((x) => x.id === s.id) + 1).find((x) => x.videoId || x.liveAt);
  const rtl = document.documentElement.dir === "rtl";
  const BackIcon = rtl ? ArrowRight : ArrowLeft;
  const NextIcon = rtl ? ArrowLeft : ArrowRight;

  return (
    <div className="container page">
      <Link to={`/courses/${courseId}`} className="btn ghost sm" style={{ marginBlockEnd: 12 }}>
        <BackIcon aria-hidden="true" />
        {t("watch.back")}
      </Link>
      <div className="watch-layout">
        <div className="stack">
          <SessionPlayer key={s.id} session={s} extra={extras[extra] || null} extraAt={extra || 0} />
          <div className="row-between">
            <h1 style={{ fontSize: "1.375rem" }}>{s.title}</h1>
            {next && (
              <Link className="btn secondary sm" to={`/watch/${next.id}`}>
                {t("watch.next")}
                <NextIcon aria-hidden="true" />
              </Link>
            )}
          </div>
          {s.description && <p dir="auto" className="muted" style={{ whiteSpace: "pre-wrap", maxWidth: "70ch" }}>{s.description}</p>}
          {open && <LectureParts session={s} enrolled={enrolled} tasks={tasks} subs={subs} grades={grades} extras={extras} playing={extra} onPlay={playExtra} />}
        </div>
        <aside className="stack">
          {canSee && <div className="panel"><Comments key={s.id} session={s} /></div>}
          <CourseLinks course={course.data} />
          <p className="tiny muted">{t("watch.notice")}</p>
        </aside>
      </div>
      {enrolled && <Assistant courseId={courseId} />}
    </div>
  );
}

export default Watch;
