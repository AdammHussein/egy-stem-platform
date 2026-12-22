import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, doc, limit, orderBy, query, updateDoc, where } from "firebase/firestore";
import { Award, BookOpen, Clapperboard, Flame, Puzzle, Rocket, Star, Trophy, Zap } from "lucide-react";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { isEnrollmentActive, toMillis } from "../lib/data";
import { useNow } from "../lib/useNow";
import { Button, Empty, Field, Notice, PageSkeleton, Pill, Progress, useToast } from "../components/ui";
import { CourseCover } from "./Courses";

const BADGE_ICONS = {
  first_submission: Rocket,
  first_session: Clapperboard,
  first_full_score: Star,
  five_tasks: Puzzle,
  streak_3: Flame,
  streak_7: Zap,
  course_complete: Trophy,
};

function CourseRow({ courseId, uid }) {
  const { t, L, fmtDate } = useI18n();
  const now = useNow();
  const course = useLive(doc(db, "courses", courseId), `course-${courseId}`);
  const stats = useLive(doc(db, "courseStudentStats", `${uid}_${courseId}`), `css-${uid}-${courseId}`);
  const tasks = useLive(query(collection(db, "tasks"), where("courseId", "==", courseId), orderBy("dueAt")), `tasks-${courseId}`);
  const subs = useLive(query(collection(db, "submissions"), where("uid", "==", uid), where("courseId", "==", courseId)), `subs-${uid}-${courseId}`);
  if (!course.data) return null;
  const s = stats.data;
  const submitted = new Set((subs.data || []).map((x) => x.taskId));
  const upcoming = (tasks.data || []).filter((tk) => !submitted.has(tk.id) && toMillis(tk.dueAt) > now - 14 * 86400000).slice(0, 3);

  return (
    <article className="panel flush">
      <div className="learn-card">
        <CourseCover course={course.data} />
        <div className="stack" style={{ padding: 18, gap: 10 }}>
          <div className="row-between">
            <h3><Link to={`/courses/${courseId}`}>{L(course.data.title)}</Link></h3>
            <Link className="btn primary sm" to={`/courses/${courseId}`}>{t("course.continue")}</Link>
          </div>
          {s && s.videosTotal > 0 && (
            <div className="stack" style={{ gap: 4 }}>
              <span className="tiny muted num">{t("course.progress", { done: s.videosCompleted, total: s.videosTotal })}</span>
              <Progress value={(s.videosCompleted / s.videosTotal) * 100} label={L(course.data.title)} />
            </div>
          )}
          {upcoming.length > 0 && (
            <ul className="stack" style={{ gap: 6, listStyle: "none" }}>
              {upcoming.map((tk) => {
                const late = toMillis(tk.dueAt) < now;
                return (
                  <li key={tk.id} className="row-between small">
                    <Link className="link" to={`/tasks/${tk.id}`}>{tk.title}</Link>
                    <Pill tone={late ? "warn" : ""}>{late ? t("status.late") : t("course.due", { date: fmtDate(tk.dueAt, { dateStyle: "medium" }) })}</Pill>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </article>
  );
}

function Settings({ profile }) {
  const { t } = useI18n();
  const toast = useToast();
  const [nickname, setNickname] = useState(profile.nickname || "");
  const [optIn, setOptIn] = useState(!!profile.leaderboardOptIn);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setNickname(profile.nickname || "");
    setOptIn(!!profile.leaderboardOptIn);
  }, [profile.nickname, profile.leaderboardOptIn]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateDoc(doc(db, "users", profile.id), { nickname: nickname.trim().slice(0, 24) || null, leaderboardOptIn: optIn });
      toast(t("dash.saved"));
    } catch {
      toast(t("err.generic"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel stack" onSubmit={save}>
      <h3>{t("dash.settings")}</h3>
      <Field label={t("dash.nickname")}>
        <input className="input" value={nickname} maxLength={24} onChange={(e) => setNickname(e.target.value)} />
      </Field>
      <label className="check small">
        <input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
        <span>{t("dash.leaderboardOptIn")}</span>
      </label>
      <div><Button type="submit" variant="secondary" size="sm" loading={busy}>{t("dash.save")}</Button></div>
    </form>
  );
}

function Leaderboard({ optedIn }) {
  const { t } = useI18n();
  const board = useLive(optedIn ? query(collection(db, "leaderboard"), orderBy("points", "desc"), limit(10)) : null, optedIn ? "leaderboard" : null);
  return (
    <div className="panel stack">
      <h3>{t("dash.leaderboard")}</h3>
      {!optedIn ? (
        <p className="small muted">{t("dash.leaderboardOff")}</p>
      ) : (
        <ol className="stack" style={{ gap: 6, paddingInlineStart: 20 }}>
          {(board.data || []).map((r) => (
            <li key={r.id} className="small">
              <span className="row-between"><span>{r.nickname}</span><strong className="num">{r.points}</strong></span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Learn() {
  const { t, L } = useI18n();
  const { user, profile } = useAuth();
  const enrollments = useLive(query(collection(db, "enrollments"), where("uid", "==", user.uid)), `enr-${user.uid}`);
  const stats = useLive(doc(db, "userStats", user.uid), `stats-${user.uid}`);
  const mine = useLive(query(collection(db, "userAchievements"), where("uid", "==", user.uid)), `ua-${user.uid}`);
  const all = useLive(collection(db, "achievements"), "achievements");
  const needsConsent = profile && profile.ageGroup !== "18+";
  const consent = useLive(needsConsent ? doc(db, "consents", user.uid) : null, needsConsent ? `consent-${user.uid}` : null);

  if (enrollments.loading || !profile) return <PageSkeleton />;
  const active = (enrollments.data || []).filter((e) => isEnrollmentActive(e));
  const earned = new Set((mine.data || []).map((a) => a.achievementId));

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>{t("dash.hello", { name: profile.name?.split(" ")[0] || "" })}</h1>
          <p>{t("dash.lead")}</p>
        </div>
      </div>

      {needsConsent && !consent.loading && consent.data?.status !== "verified" && (
        <div style={{ marginBlockEnd: 24 }}>
          {consent.data?.status === "pending" ? (
            <Notice>{t("consent.pending")}</Notice>
          ) : (
            <Notice tone="warn" action={<Link className="btn primary sm" to="/consent">{t("consent.bannerCta")}</Link>}>
              {consent.data?.status === "rejected" ? t("consent.rejected") : t("consent.banner")}
            </Notice>
          )}
        </div>
      )}

      <div className="dash-grid">
        <section className="stack" aria-labelledby="my-courses">
          <h2 id="my-courses">{t("dash.myCourses")}</h2>
          {active.length === 0 ? (
            <div className="panel">
              <Empty icon={BookOpen} action={<Link className="btn primary" to="/courses">{t("dash.browse")}</Link>}>{t("dash.noCourses")}</Empty>
            </div>
          ) : (
            active.map((e) => <CourseRow key={e.id} courseId={e.courseId} uid={user.uid} />)
          )}
        </section>

        <aside className="stack">
          <div className="panel stack">
            <div className="row-between">
              <h3>{t("dash.points")}</h3>
              <Award aria-hidden="true" width={20} />
            </div>
            <div className="points num">{stats.data?.points || 0}</div>
            <h3 style={{ marginBlockStart: 8 }}>{t("dash.badges")}</h3>
            {(all.data || []).length === 0 && earned.size === 0 ? (
              <p className="small muted">{t("dash.noBadges")}</p>
            ) : (
              <div className="badges">
                {(all.data || []).sort((a, b) => (a.order || 0) - (b.order || 0)).map((b) => {
                  const Icon = BADGE_ICONS[b.id] || Award;
                  const has = earned.has(b.id);
                  return (
                    <div key={b.id} className={`badge-tile ${has ? "" : "locked"}`} title={L(b.description)}>
                      <span className="medal"><Icon aria-hidden="true" /></span>
                      <span>{L(b.title)}</span>
                      <span className="sr-only">{has ? "✓" : ""}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <Leaderboard optedIn={!!profile.leaderboardOptIn} />
          <Settings profile={profile} />
        </aside>
      </div>
    </div>
  );
}

export default Learn;
