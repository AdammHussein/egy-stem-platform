import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { CalendarClock, Download, Lock, Monitor, MonitorPlay, Radio, Smartphone } from "lucide-react";
import { auth, db, KEY_ENDPOINT, VIDEO_BASE } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { ANDROID_APP_URL, PLAYER_DOWNLOAD_URL, progressId } from "../lib/data";
import { Empty, Notice, PageSkeleton, Pill } from "./ui";
import SecureVideoPlayer from "./SecureVideoPlayer";
import YouTubePlayer from "./YouTubePlayer";
import ChargeCard from "./ChargeCard";
import { attendanceOpen, isYoutubeVideo, liveState, recordingReady } from "../lib/live";
import { useCharge } from "../lib/useCharge";
import { useNow } from "../lib/useNow";
import { desktop, device, openInPlayer, playerLink, protectedApp } from "../lib/desktop";
import { useCourseData } from "../lib/course";
import { touchActivity } from "../lib/activity";
import { react } from "../lib/zaki";
import { useGate } from "../lib/gate";
import { extraLink } from "../lib/extras";

const FLUSH_EVERY_MS = 60_000;

/**
 * Writes progress/{uid}_{videoId}. Matches the Firestore rule bounds:
 * first write <= 60 s watched, later writes grow at most ~2.5x wall-clock time.
 */
function useProgressWriter({ uid, video, session, existing }) {
  const acc = useRef(null);
  const last = useRef(null);
  const duration = useRef(0);
  const position = useRef(0);

  useEffect(() => {
    if (acc.current === null && existing !== undefined) {
      acc.current = existing?.watchedSeconds || 0;
      last.current = existing ? { watched: existing.watchedSeconds, at: Date.now(), exists: true, completed: existing.completed } : null;
    }
  }, [existing]);

  const flush = useCallback(
    async (force = false) => {
      if (!uid || !video || acc.current === null || !duration.current) return;
      const now = Date.now();
      if (!force && last.current && now - last.current.at < FLUSH_EVERY_MS) return;
      const dur = Math.floor(duration.current);
      let watched = Math.min(Math.floor(acc.current), dur);
      if (!last.current?.exists) {
        watched = Math.min(watched, 60);
      } else {
        const elapsed = (now - last.current.at) / 1000;
        watched = Math.max(last.current.watched, Math.min(watched, Math.floor(last.current.watched + elapsed * 2.4 + 10)));
        if (watched === last.current.watched && !force) return;
      }
      const completed = last.current?.completed || watched >= dur * 0.9;
      try {
        await setDoc(doc(db, "progress", progressId(uid, video.id)), {
          uid,
          videoId: video.id,
          courseId: video.courseId,
          sessionId: session.id,
          position: Math.floor(position.current),
          duration: dur,
          watchedSeconds: watched,
          completed,
          updatedAt: serverTimestamp(),
        });
        if (completed && !last.current?.completed) react("sessionDone");
        last.current = { watched, at: now, exists: true, completed };
        touchActivity(uid);
      } catch {
        // A rejected write (e.g. clock skew) is retried on the next flush.
      }
    },
    [uid, video, session]
  );

  const onTick = useCallback(
    ({ position: p, duration: d, delta }) => {
      position.current = p;
      if (d && Number.isFinite(d)) duration.current = d;
      if (acc.current !== null) acc.current += delta;
      flush(false);
    },
    [flush]
  );

  useEffect(() => () => void flush(true), [flush]);
  return { onTick, flushNow: () => flush(true) };
}

/**
 * Writes attendance/{sessionId}_{uid} once a minute while the live class is on this screen, and returns the minutes.
 * Rules allow writes only from the start time to 30 minutes after the end, and minutes can't grow faster than the clock.
 * counts: how often the robot asked to be charged, and was (useCharge).
 */
function useAttendance({ uid, session, active, counts }) {
  const minutes = useRef(null);
  const before = useRef({ asked: 0, answered: 0 }); // from earlier visits to the same class
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (!active || !uid || !session?.id) return undefined;
    // One-time read, not a live listener: listening to a doc this page also writes can trip a
    // Firestore SDK assertion when the first read is denied or offline.
    const ref = doc(db, "attendance", `${session.id}_${uid}`);
    let stopped = false;
    const beat = async () => {
      if (stopped) return;
      try {
        if (minutes.current === null) {
          const snap = await getDoc(ref);
          minutes.current = snap.exists() ? snap.data().minutes || 0 : -1;
          before.current = { asked: snap.data()?.asked || 0, answered: snap.data()?.answered || 0 };
          if (minutes.current >= 0) return setShown(minutes.current); // already counted: the next beat adds a minute
        }
        if (minutes.current < 0) {
          await setDoc(ref, {
            uid, sessionId: session.id, courseId: session.courseId,
            firstSeen: serverTimestamp(), lastSeen: serverTimestamp(), minutes: 0,
          });
          minutes.current = 0;
          touchActivity(uid);
        } else {
          const { asked, answered } = counts.current;
          await updateDoc(ref, { lastSeen: serverTimestamp(), minutes: minutes.current + 1, asked: before.current.asked + asked, answered: before.current.answered + answered });
          minutes.current += 1;
        }
        setShown(minutes.current);
      } catch {
        // Outside the window or offline: try again next minute.
      }
    };
    if (minutes.current === null || minutes.current < 0) beat(); // after a pause, the next minute has to pass first
    const id = setInterval(beat, 60_000);
    return () => {
      stopped = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, uid, session?.id]);
  return shown;
}

function LiveSection({ s, canSee, enrolled, watermark, labels }) {
  const { t, fmtDate } = useI18n();
  const { user } = useAuth();
  const now = useNow(30_000);
  const state = liveState(s, now);
  const link = useLive(canSee ? doc(db, "liveLinks", s.id) : null, canSee ? `live-${s.id}` : null);
  // A YouTube class plays only in the protected apps. Zoom and Meet open outside the platform anyway.
  const locked = !protectedApp && (link.data ? link.data.provider === "youtube" : isYoutubeVideo(s.videoId));
  // Attendance waits for the link, and never counts a page that only says "open the app".
  const counting = enrolled && attendanceOpen(s, now) && !!link.data && !locked;
  // Only where the class is on this screen: a student in Zoom would never see the robot ask.
  const charge = useCharge(counting && link.data?.provider === "youtube");
  const minutes = useAttendance({ uid: user?.uid, session: s, active: counting && !charge.paused, counts: charge.counts });
  const need = Math.ceil((Number(s.liveDurationMin) || 120) / 2);

  if (state === "upcoming") {
    return (
      <div className="stack">
      <div className="panel row" style={{ gap: 12 }}>
        <CalendarClock aria-hidden="true" />
        <div>
          <strong>{t("live.upcoming")}</strong>
          <div className="small muted">{fmtDate(s.liveAt, { dateStyle: "full", timeStyle: "short" })}</div>
        </div>
      </div>
      {locked && <OpenInPlayer sessionId={s.id} />}
      </div>
    );
  }
  if (state !== "open") return null;
  if (link.loading) return <PageSkeleton />;
  const l = link.data;
  if (!l) return <Notice tone="warn">{t("live.noLink")}</Notice>;
  if (l.provider === "youtube" && l.youtubeId) {
    return (
      <div className="stack" style={{ gap: 8 }}>
        <span className="row"><Pill tone="bad" icon={false}><Radio aria-hidden="true" width={14} /> {t("live.now")}</Pill></span>
        {locked ? <OpenInPlayer sessionId={s.id} /> : (
          <YouTubePlayer live youtubeId={l.youtubeId} watermark={watermark} title={s.title} labels={labels}>
            <ChargeCard charge={charge} minutes={minutes} />
          </YouTubePlayer>
        )}
        {counting && minutes !== null && <p className="small muted live-minutes" role="status">{t(minutes >= need ? "live.counted" : "live.soFar", { n: minutes, need })}</p>}
      </div>
    );
  }
  return (
    <Notice tone="info" action={<a className="btn primary" href={l.url} target="_blank" rel="noopener noreferrer"><Radio aria-hidden="true" />{t("live.join")}</a>}>
      <strong>{t("live.now")}</strong> {t(`live.via.${l.provider}`)}
      {enrolled && <p className="small">{t("live.keepOpen")} {minutes !== null && t(minutes >= need ? "live.counted" : "live.soFar", { n: minutes, need })}</p>}
    </Notice>
  );
}

/** On the website: opens the session in the Windows player or Android app, or offers to install it. */
export function OpenInPlayer({ sessionId }) {
  const { t } = useI18n();
  if (device === "ios") {
    return (
      <div className="panel stack">
        <span className="row" style={{ gap: 12 }}><Smartphone aria-hidden="true" /> <strong>{t("app.iosTitle")}</strong></span>
        <p style={{ maxWidth: "60ch" }}>{t("app.iosBody")}</p>
      </div>
    );
  }
  if (device === "android") {
    return (
      <div className="panel stack">
        <span className="row" style={{ gap: 12 }}><Smartphone aria-hidden="true" /> <strong>{t("app.androidTitle")}</strong></span>
        <p style={{ maxWidth: "60ch" }}>{t("app.androidBody")}</p>
        <div className="row">
          <a className="btn primary" href={playerLink(sessionId)}><MonitorPlay aria-hidden="true" />{t("app.androidOpen")}</a>
          <a className="btn secondary" href={ANDROID_APP_URL}><Download aria-hidden="true" />{t("app.androidDownload")}</a>
        </div>
        <p className="small muted" style={{ maxWidth: "60ch" }}>{t("app.androidHint")}</p>
      </div>
    );
  }
  return (
    <div className="panel stack">
      <span className="row" style={{ gap: 12 }}><Monitor aria-hidden="true" /> <strong>{t("app.onlyTitle")}</strong></span>
      <p style={{ maxWidth: "60ch" }}>{t("app.onlyBody")}</p>
      <div className="row">
        <button type="button" className="btn primary" onClick={() => openInPlayer(sessionId)}><MonitorPlay aria-hidden="true" />{t("app.open")}</button>
        <a className="btn secondary" href={PLAYER_DOWNLOAD_URL}><Download aria-hidden="true" />{t("app.download")}</a>
      </div>
      <p className="small muted" style={{ maxWidth: "60ch" }}>{t("app.installHint")}</p>
    </div>
  );
}

/** A YouTube recording. Its id is read from liveLinks, which only enrolled students and staff can open. */
function YoutubeRecording({ s, ...player }) {
  const { t } = useI18n();
  const link = useLive(doc(db, "liveLinks", s.id), `live-${s.id}`);
  if (link.loading) return <PageSkeleton />;
  if (!link.data?.youtubeId) return <Empty>{t("course.noVideo")}</Empty>;
  return <YouTubePlayer youtubeId={link.data.youtubeId} title={s.title} {...player} />;
}

/** The lecture waits until its quiz is passed. The database refuses the video link too, not only this page. */
function QuizFirst({ quizId }) {
  const { t } = useI18n();
  const quiz = useLive(doc(db, "quizzes", quizId), `quiz-${quizId}`);
  return (
    <div className="panel stack">
      <span className="row" style={{ gap: 12 }}><Lock aria-hidden="true" /> <strong>{t("gate.title")}</strong></span>
      <p style={{ maxWidth: "60ch" }}>{quiz.data ? t("gate.body", { quiz: quiz.data.title, n: quiz.data.pass || 0 }) : t("gate.notYet")}</p>
      {quiz.data && !desktop && <div><Link className="btn primary" to={`/quiz/${quizId}`}>{t("gate.go")}</Link></div>}
    </div>
  );
}

/**
 * Plays one session for whoever may see it: the live class, the recording, or the reason it can't play.
 * Used by the website's watch page and by the Windows player's page.
 * extra: { title, youtubeId }, a short video beside the lecture, played instead of it. It doesn't count for progress.
 */
export default function SessionPlayer({ session: s, extra = null, extraAt = 0 }) {
  const { t } = useI18n();
  const { user, profile } = useAuth();
  const { course, enrolled, canSee, enr, progress } = useCourseData(s.courseId);
  const gate = useGate(s, enrolled);
  const video = useLive(s.videoId && canSee ? doc(db, "videos", s.videoId) : null, s.videoId && canSee ? `video-${s.videoId}` : null);
  const existing = progress.loading ? undefined : (progress.data || []).find((p) => p.videoId === s.videoId) || null;
  const { onTick, flushNow } = useProgressWriter({ uid: user?.uid, video: video.data, session: s, existing });

  if (course.loading || enr.loading || gate.loading) return <PageSkeleton />;
  if (!canSee) {
    return (
      <Notice tone="warn" action={desktop ? null : <Link className="btn primary sm" to="/courses">{t("courses.request")}</Link>}>
        {t("course.notEnrolled")}
      </Notice>
    );
  }

  if (gate.quizId) return <QuizFirst quizId={gate.quizId} />;

  const watermark = `${profile?.name || user.email || ""} · ${user.uid.slice(0, 6)}`;
  const live = liveState(s);
  const startAt = existing?.completed ? 0 : existing?.position || 0;
  const labels = {
    fullscreen: t("player.fullscreen"),
    exitFullscreen: t("player.exitFullscreen"),
    loginRequired: t("player.loginRequired"),
    forbidden: t("player.forbidden"),
    unsupported: t("player.unsupported"),
    error: t("player.error"),
    tampered: t("player.tampered"),
    rate: t("player.rate"),
    recorder: t("player.recorder"),
    youtubeError: t("player.youtubeError"),
    playPause: t("player.playPause"),
    mute: t("player.mute"),
    volume: t("player.volume"),
    slow: t("player.slow"),
    slowLive: t("player.slowLive"),
    seek: t("player.seek"),
    speed: t("player.speed"),
    atLive: t("player.atLive"),
    goLive: t("player.goLive"),
  };

  if (extra) {
    if (!protectedApp) return <OpenInPlayer sessionId={extraLink(s.id, extraAt)} />;
    return <YouTubePlayer key={extra.youtubeId} youtubeId={extra.youtubeId} title={extra.title} watermark={watermark} labels={labels} />;
  }

  if (s.liveAt && (live === "open" || !recordingReady(s))) {
    return (
      <div className="stack">
        <LiveSection s={s} canSee={canSee} enrolled={enrolled} watermark={watermark} labels={labels} />
        {live === "ended" && <Empty>{t("live.recordingSoon")}</Empty>}
      </div>
    );
  }
  if (video.loading) return <PageSkeleton />;
  if (!video.data) return <Empty>{t("course.noVideo")}</Empty>;
  // Always: a recording never plays where the system can't block screenshots and screen recording.
  if (!protectedApp) return <OpenInPlayer sessionId={s.id} />;
  if (progress.loading) return <PageSkeleton />;
  if (isYoutubeVideo(s.videoId)) {
    return <YoutubeRecording key={s.id} s={s} watermark={watermark} labels={labels} startAt={startAt} onTick={onTick} onPause={flushNow} />;
  }
  return (
    <SecureVideoPlayer
      src={`${VIDEO_BASE}/${video.data.r2Path || video.data.id}/master.m3u8`}
      getToken={(force) => auth.currentUser.getIdToken(force)}
      watermark={watermark}
      startAt={startAt}
      onTick={onTick}
      onPause={flushNow}
      onEnded={flushNow}
      labels={labels}
      keyEndpoint={KEY_ENDPOINT}
    />
  );
}
