import { useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { collection, doc, limit, orderBy, query, where } from "firebase/firestore";
import { Award, BookOpen, Clapperboard, Flame, Puzzle, Rocket, Star, Trophy, Zap } from "lucide-react";
import { db } from "../firebase/config";
import { saveLeaderboardChoice } from "../firebase/api";
import { useMyBadges } from "../lib/useMyBadges";
import { BADGES } from "../../../shared/logic/badges.js";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { isEnrollmentActive, sessionState, toMillis } from "../lib/data";
import { useNow } from "../lib/useNow";
import { liveState, recordingReady } from "../lib/live";
import { openInPlayer } from "../lib/desktop";
import { useLocks } from "../lib/gate";
import { getControls, onControls } from "../lib/zaki";
import InstallHint from "../components/InstallHint";
import NextSteps from "../components/NextSteps";
import NowCard from "../components/NowCard";
import Zaki from "../components/Zaki";
import { Button, Empty, Field, Notice, Nodes, PageSkeleton, Pill, useToast } from "../components/ui";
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

/** The live class, the next one and open quizzes of one course. */
function CourseNow({ courseId, uid }) {
  const { L } = useI18n();
  const course = useLive(doc(db, "courses", courseId), `course-${courseId}`);
  return course.data ? <NowCard courseId={courseId} courseTitle={L(course.data.title)} uid={uid} /> : null;
}

function CourseRow({ courseId, uid }) {
  const { t, L, fmtDate } = useI18n();
  const now = useNow();
  const course = useLive(doc(db, "courses", courseId), `course-${courseId}`);
  const sessions = useLive(query(collection(db, "sessions"), where("courseId", "==", courseId), orderBy("order")), `sessions-${courseId}`);
  const progress = useLive(query(collection(db, "progress"), where("uid", "==", uid), where("courseId", "==", courseId)), `progress-${uid}-${courseId}`);
  const tasks = useLive(query(collection(db, "tasks"), where("courseId", "==", courseId), orderBy("dueAt")), `tasks-${courseId}`);
  const subs = useLive(query(collection(db, "submissions"), where("uid", "==", uid), where("courseId", "==", courseId)), `subs-${uid}-${courseId}`);
  const locked = useLocks(courseId, true);
  if (!course.data) return null;
  const byVideo = Object.fromEntries((progress.data || []).map((p) => [p.videoId, p]));
  const items = (sessions.data || []).map((x) => ({
    state: x.videoId ? sessionState(byVideo[x.videoId]) : "",
    title: x.title,
    ...(recordingReady(x, now) && !locked(x) && { to: `/watch/${x.id}`, onClick: () => openInPlayer(x.id) }),
  }));
  const progressLabel = t("course.progress", { done: items.filter((x) => x.state === "watched").length, total: (sessions.data || []).filter((x) => x.videoId).length });
  const submitted = new Set((subs.data || []).map((x) => x.taskId));
  const upcoming = (tasks.data || []).filter((tk) => !submitted.has(tk.id) && toMillis(tk.dueAt) > now - 14 * 86400000).slice(0, 3);

  const live = (sessions.data || []).find((x) => liveState(x, now) === "open");
  return (
    <article className={`panel flush ${live ? "course-live" : ""}`}>
      <div className="learn-card">
        <CourseCover course={course.data} />
        <div className="stack" style={{ padding: 18, gap: 10 }}>
          <div className="row-between">
            <h3><Link to={`/courses/${courseId}`}>{L(course.data.title)}</Link>{live && <> <span className="live-tag"><span className="live-dot" aria-hidden="true" />{t(toMillis(live.liveAt) > now ? "now.soon" : "live.now")}</span></>}</h3>
            <Link className="btn primary sm" to={`/courses/${courseId}`}>{t("course.continue")}</Link>
          </div>
          {items.length > 0 && (
            <div className="stack" style={{ gap: 8 }}>
              <span className="tiny muted num">{progressLabel}</span>
              <Nodes items={items} label={progressLabel} />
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
      await saveLeaderboardChoice({ uid: profile.id, nickname: nickname.trim().slice(0, 24) || null, optIn });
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

function Board({ courseId }) {
  const { L } = useI18n();
  const course = useLive(doc(db, "courses", courseId), `course-${courseId}`);
  const board = useLive(query(collection(db, "leaderboard"), where("courseId", "==", courseId), orderBy("points", "desc"), limit(10)), `board-${courseId}`);
  if (!board.data?.length) return null;
  return (
    <div className="stack" style={{ gap: 6 }}>
      <span className="small muted">{L(course.data?.title)}</span>
      <ol className="stack" style={{ gap: 6, paddingInlineStart: 20 }}>
        {board.data.map((r) => (
          <li key={r.id} className="small">
            <span className="row-between"><span>{r.nickname}</span><strong className="num">{r.points}</strong></span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Leaderboard({ optedIn, courseIds }) {
  const { t } = useI18n();
  return (
    <div className="panel stack">
      <h3>{t("dash.leaderboard")}</h3>
      {!optedIn ? (
        <p className="small muted">{t("dash.leaderboardOff")}</p>
      ) : (
        <>
          {courseIds.map((id) => <Board key={id} courseId={id} />)}
        </>
      )}
    </div>
  );
}

/** Zaki's or Farida's outfit, weather, tricks and settings. */
function BuddyControls() {
  const { t } = useI18n();
  const open = useSyncExternalStore(onControls, getControls);
  if (!open) return null;
  return <button type="button" className="btn on-board sm hello-buddy" onClick={open} aria-haspopup="dialog"><Zaki head />{t("zaki.options")}</button>;
}

function Learn() {
  const { t, L } = useI18n();
  const { user, profile, role } = useAuth();
  const info = useLive(doc(db, "studentInfo", user.uid), `info-${user.uid}`);
  const enrollments = useLive(query(collection(db, "enrollments"), where("uid", "==", user.uid)), `enr-${user.uid}`);
  const needsConsent = profile && profile.ageGroup !== "18+";
  const active = (enrollments.data || []).filter((e) => isEnrollmentActive(e));
  const badges = useMyBadges(user.uid, enrollments.loading ? null : active.map((e) => e.courseId));
  const consent = useLive(needsConsent ? doc(db, "consents", user.uid) : null, needsConsent ? `consent-${user.uid}` : null);

  if (enrollments.loading || !profile) return <PageSkeleton />;
  const earned = new Set(badges.earned.map((b) => b.id));

  return (
    <div className="container page">
      <header className="hello board">
        <div className="stack" style={{ gap: 12, justifyItems: "start" }}>
          <h1>{t("dash.hello", { name: profile.name?.split(" ")[0] || "" })}</h1>
          <div className="row">
            {role === "student" && info.data && <Link className="btn on-board sm" to="/my-info">{t("info.title")}</Link>}
            <BuddyControls />
          </div>
        </div>
        <dl className="hello-stats">
          <div><dt>{t("dash.points")}</dt><dd className="num">{badges.points}</dd></div>
          <div><dt>{t("dash.badges")}</dt><dd className="num" dir="ltr">{earned.size}<small>/{Object.keys(BADGES).length}</small></dd></div>
        </dl>
      </header>

      <InstallHint />

      {role === "student" && !info.loading && !info.data && (
        <div style={{ marginBlockEnd: 24 }}>
          <Notice tone="warn" action={<Link className="btn primary sm" to="/my-info">{t("info.complete")}</Link>}>{t("info.ask")}</Notice>
        </div>
      )}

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

      {active.map((e) => <CourseNow key={e.id} courseId={e.courseId} uid={user.uid} />)}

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
          {/* The team is for the STEM school age, not the youngest students. */}
          {role === "student" && enrollments.data?.length > 0 && <NextSteps uid={user.uid} team={profile.ageGroup !== "8-12"} />}
        </section>

        <aside className="stack">
          <div className="panel stack">
            <h3>{t("dash.badges")}</h3>
            {earned.size === 0 && <p className="small muted">{t("dash.noBadges")}</p>}
              <div className="badges">
                {Object.entries(BADGES).map(([id, badge]) => ({ id, ...badge })).map((b) => {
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
          </div>
          <Leaderboard optedIn={!!profile.leaderboardOptIn} courseIds={active.map((e) => e.courseId)} />
          <Settings profile={profile} />
        </aside>
      </div>
    </div>
  );
}

export default Learn;
