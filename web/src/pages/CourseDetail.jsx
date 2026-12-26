import { Link, useParams } from "react-router-dom";
import { collection, orderBy, query, where } from "firebase/firestore";
import { Check, ClipboardList, FileText, Lock, Megaphone, Play, Radio } from "lucide-react";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { sessionState, toMillis } from "../lib/data";
import { useCourseData } from "../lib/course";
import { Empty, Notice, Nodes, PageSkeleton } from "../components/ui";
import { CourseLinks, QuizRow, TaskRow } from "../components/CourseRows";
import Assistant from "../components/Assistant";
import { CourseCertificate } from "../components/MyCertificates";
import { CourseCover } from "./Courses";
import { isYoutubeVideo, liveState, recordingReady } from "../lib/live";
import { useNow } from "../lib/useNow";
import { openInPlayer } from "../lib/desktop";
import { useLocks } from "../lib/gate";

function CourseDetail() {
  const { courseId } = useParams();
  const { t, L, fmtDate } = useI18n();
  const { user } = useAuth();
  const now = useNow(60_000);
  const { course, sessions, enrolled, canSee, enr, progress, tasks, subs, grades } = useCourseData(courseId);
  const announcements = useLive(
    canSee ? query(collection(db, "announcements"), where("courseId", "==", courseId), orderBy("createdAt", "desc")) : null,
    canSee ? `ann-${courseId}` : null
  );

  const quizzes = useLive(canSee ? query(collection(db, "quizzes"), where("courseId", "==", courseId), where("published", "==", true)) : null, canSee ? `quizzes-${courseId}` : null);
  const tries = useLive(enrolled ? query(collection(db, "quizAttempts"), where("uid", "==", user.uid), where("courseId", "==", courseId)) : null, enrolled ? `tries-${user.uid}-${courseId}` : null);

  const locked = useLocks(courseId, enrolled);

  if (course.loading) return <PageSkeleton />;
  if (!course.data) {
    return (
      <div className="container page">
        <Empty>{t("common.notFound")}</Empty>
      </div>
    );
  }

  const c = course.data;
  const sess = sessions.data || [];
  const progByVideo = Object.fromEntries((progress.data || []).map((p) => [p.videoId, p]));
  const watched = sess.filter((s) => s.videoId && progByVideo[s.videoId]?.completed).length;
  const withVideo = sess.filter((s) => s.videoId).length;
  const subByTask = Object.fromEntries((subs.data || []).map((s) => [s.taskId, s]));
  const gradeByTask = Object.fromEntries((grades.data || []).map((g) => [g.taskId, g]));
  // Opens the installed player at once; the watch page behind it offers the download if it isn't installed.
  const openPlayer = (s) => openInPlayer(s.id);
  const tried = Object.fromEntries((tries.data || []).map((a) => [a.quizId, a]));
  const quizList = [...(quizzes.data || [])].sort((a, b) => (a.slot || 99) - (b.slot || 99));
  const partsOf = (s) => [[s.handouts, "handouts.count"], [s.extras, "extras.count"], [(tasks.data || []).filter((x) => x.sessionId === s.id).length, "lecture.tasks"], [quizList.filter((q) => q.sessionId === s.id).length, "lecture.quizzes"]].filter(([n]) => n > 0);
  const nextSession = sess.find((s) => recordingReady(s, now) && !locked(s) && !progByVideo[s.videoId]?.completed);

  return (
    <div className="container page">
      <header className="course-top board">
            <h1>{L(c.title)}</h1>
            <p>{L(c.description)}</p>
            {!canSee && (
              <Notice
                tone={enr.data?.[0] ? "warn" : "info"}
                action={<Link className="btn primary sm" to="/courses">{t("courses.request")}</Link>}
              >
                {enr.data?.[0] ? t("courses.expired") : user ? t("course.notEnrolled") : t("courses.loginToJoin")}
              </Notice>
            )}
            {canSee && sess.length > 0 && (
              <div className="stack" style={{ gap: 8 }}>
                {withVideo > 0 && <span className="small num">{t("course.progress", { done: watched, total: withVideo })}</span>}
                <Nodes items={sess.map((s) => ({ state: s.videoId ? sessionState(progByVideo[s.videoId]) : "", title: s.title, ...(recordingReady(s, now) && !locked(s) && { to: `/watch/${s.id}`, onClick: () => openPlayer(s) }) }))} label={t("course.progress", { done: watched, total: withVideo })} />
              </div>
            )}
            {canSee && nextSession && (
              <div>
                <Link className="btn signal" to={`/watch/${nextSession.id}`} onClick={() => openPlayer(nextSession)}>
                  <Play aria-hidden="true" />
                  {watched > 0 ? t("course.continue") : t("course.watch")}: {nextSession.title}
                </Link>
              </div>
            )}
      </header>
      {user && <CourseCertificate uid={user.uid} courseId={courseId} />}

      <div className="course-layout">
        <div className="stack-lg">

          <section aria-labelledby="sessions-h">
            <h2 id="sessions-h" style={{ marginBlockEnd: 12 }}>{canSee ? t("course.sessions") : t("course.outline")}</h2>
            <div className="panel flush">
              {sess.length === 0 ? (
                <Empty>{t("course.noVideo")}</Empty>
              ) : (
                <ol className="session-list">
                  {sess.map((s, i) => {
                    const st = sessionState(progByVideo[s.videoId]);
                    return (
                      <li key={s.id} className={liveState(s, now) === "open" ? "is-live" : st === "watched" ? "watched" : undefined}>
                        <span className={`session-num ${st === "progress" ? "doing" : st}`} aria-hidden="true">
                          {st === "watched" ? <Check /> : !canSee || locked(s) ? <Lock /> : <span className="num">{i + 1}</span>}
                        </span>
                        <div>
                          <h3 style={{ fontSize: "1rem" }}>{canSee ? <Link className="plain-link" to={`/watch/${s.id}`}>{s.title}</Link> : s.title}</h3>
                          <div className="row tiny muted">
                            {s.durationMin > 0 && <span className="num">{t("common.minutes", { n: s.durationMin })}</span>}
                            {s.liveAt && liveState(s, now) === "open" && <span className="live-tag"><span className="live-dot" aria-hidden="true" />{t(toMillis(s.liveAt) > now ? "now.soon" : "live.now")}</span>}
                            {s.liveAt && liveState(s, now) !== "ended" && (
                              <span className="row" style={{ gap: 4 }}><Radio aria-hidden="true" width={14} />{t("live.at", { date: fmtDate(s.liveAt) })}</span>
                            )}
                            {canSee && recordingReady(s, now) && (
                              <span>{st === "watched" ? t("course.watched") : st === "progress" ? t("course.inProgress") : t("course.notStarted")}</span>
                            )}
                            {canSee && partsOf(s).length > 0 && (
                              <Link className="link row" style={{ gap: 4 }} to={`/watch/${s.id}`}><FileText aria-hidden="true" width={14} />{partsOf(s).map(([n, k]) => t(k, { n })).join(" · ")}</Link>
                            )}
                          </div>
                        </div>
                        {locked(s) ? (
                          <Link className="btn secondary sm" to={`/quiz/${s.needsQuiz}`} aria-label={`${t("gate.short")}: ${s.title}`}>{t("gate.short")}</Link>
                        ) : canSee && s.liveAt && liveState(s, now) === "open" ? (
                          <Link className="btn signal sm" to={`/watch/${s.id}`} onClick={() => isYoutubeVideo(s.videoId) && openPlayer(s)}>
                            <Radio aria-hidden="true" />
                            {t("live.join")}
                          </Link>
                        ) : canSee && recordingReady(s, now) ? (
                          <Link className="btn secondary sm" to={`/watch/${s.id}`} onClick={() => openPlayer(s)} aria-label={`${t("course.watch")}: ${s.title}`}>
                            <Play aria-hidden="true" />
                            {t("course.watch")}
                          </Link>
                        ) : canSee && liveState(s, now) !== "upcoming" ? (
                          <span className="tiny muted">{t("course.noVideo")}</span>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </section>

          {canSee && (
            <section aria-labelledby="tasks-h">
              <h2 id="tasks-h" style={{ marginBlockEnd: 12 }}>{t("course.tasks")}</h2>
              <div className="panel flush">
                {(tasks.data || []).length === 0 ? (
                  <Empty icon={ClipboardList}>{t("course.noTasks")}</Empty>
                ) : (
                  (tasks.data || []).map((task) => <TaskRow key={task.id} task={task} submission={subByTask[task.id]} grade={gradeByTask[task.id]} />)
                )}
              </div>
            </section>
          )}
          {canSee && quizList.length > 0 && (
            <section aria-labelledby="quizzes-h">
              <h2 id="quizzes-h" style={{ marginBlockEnd: 12 }}>{t("quiz.tab")}</h2>
              <div className="panel flush">
                {quizList.map((q) => <QuizRow key={q.id} quiz={q} attempt={tried[q.id]} now={now} />)}
              </div>
            </section>
          )}
        </div>

        <aside className="stack">
          <div className="panel flush">
            <CourseCover course={c} />
          </div>
          <CourseLinks course={c} />
          {canSee && (
            <div className="panel">
              <div className="panel-title">
                <h3>{t("course.announcements")}</h3>
                <Megaphone aria-hidden="true" width={18} />
              </div>
              {(announcements.data || []).length === 0 ? (
                <p className="small muted">{t("course.noAnnouncements")}</p>
              ) : (
                <ul className="list" style={{ marginInline: -20 }}>
                  {announcements.data.slice(0, 5).map((a) => (
                    <li key={a.id}>
                      <strong>{a.title}</strong>
                      <p dir="auto" className="small" style={{ whiteSpace: "pre-wrap" }}>{a.body}</p>
                      <span className="tiny muted">{fmtDate(a.createdAt, { dateStyle: "medium" })}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </aside>
      </div>
      {enrolled && <Assistant courseId={courseId} />}
    </div>
  );
}

export default CourseDetail;
