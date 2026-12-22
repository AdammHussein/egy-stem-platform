import { useCallback, useEffect, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { ArrowLeft, ArrowRight, CalendarClock, Download, Monitor, Radio, ShieldCheck } from "lucide-react";
import { auth, db, KEY_ENDPOINT, VIDEO_BASE } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { PLAYER_DOWNLOAD_URL, progressId } from "../lib/data";
import { Empty, Notice, PageSkeleton, Pill } from "../components/ui";
import SecureVideoPlayer from "../components/SecureVideoPlayer";
import YouTubePlayer from "../components/YouTubePlayer";
import { isYoutubeVideo, liveState, recordingReady } from "../lib/live";
import { useNow } from "../lib/useNow";
import { desktop } from "../lib/desktop";
import Assistant from "../components/Assistant";
import { useCourseData } from "../lib/course";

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
        last.current = { watched, at: now, exists: true, completed };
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
 * Writes attendance/{sessionId}_{uid} once a minute while the live class page is open.
 * Rules allow writes only inside the class window, and minutes can't grow faster than the clock.
 */
function useAttendance({ uid, session, active }) {
  const minutes = useRef(null);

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
          if (minutes.current >= 0) return; // already counted: the next beat adds a minute
        }
        if (minutes.current < 0) {
          await setDoc(ref, {
            uid, sessionId: session.id, courseId: session.courseId,
            firstSeen: serverTimestamp(), lastSeen: serverTimestamp(), minutes: 0,
          });
          minutes.current = 0;
        } else {
          await updateDoc(ref, { lastSeen: serverTimestamp(), minutes: minutes.current + 1 });
          minutes.current += 1;
        }
      } catch {
        // Outside the window or offline: try again next minute.
      }
    };
    beat();
    const id = setInterval(beat, 60_000);
    return () => {
      stopped = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, uid, session?.id]);
}

function LiveSection({ s, canSee, enrolled, watermark, labels }) {
  const { t, fmtDate } = useI18n();
  const { user } = useAuth();
  const now = useNow(30_000);
  const state = liveState(s, now);
  const link = useLive(canSee ? doc(db, "liveLinks", s.id) : null, canSee ? `live-${s.id}` : null);
  useAttendance({ uid: user?.uid, session: s, active: enrolled && state === "open" });

  if (state === "upcoming") {
    return (
      <div className="panel row" style={{ gap: 12 }}>
        <CalendarClock aria-hidden="true" />
        <div>
          <strong>{t("live.upcoming")}</strong>
          <div className="small muted">{fmtDate(s.liveAt, { dateStyle: "full", timeStyle: "short" })}</div>
        </div>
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
        <YouTubePlayer live youtubeId={l.youtubeId} watermark={watermark} title={s.title} labels={labels} />
      </div>
    );
  }
  return (
    <Notice tone="info" action={<a className="btn primary" href={l.url} target="_blank" rel="noopener noreferrer"><Radio aria-hidden="true" />{t("live.join")}</a>}>
      <strong>{t("live.now")}</strong> {t(`live.via.${l.provider}`)}
    </Notice>
  );
}

/** Shown on the website instead of a recording that plays only in the Windows app. */
function AppOnly() {
  const { t } = useI18n();
  return (
    <div className="panel stack">
      <span className="row" style={{ gap: 12 }}><Monitor aria-hidden="true" /> <strong>{t("app.onlyTitle")}</strong></span>
      <p style={{ maxWidth: "60ch" }}>{t("app.onlyBody")}</p>
      <div>
        <a className="btn primary" href={PLAYER_DOWNLOAD_URL}><Download aria-hidden="true" />{t("app.download")}</a>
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

function Watch() {
  const { sessionId } = useParams();
  const { t, assistantName } = useI18n();
  const { user, profile } = useAuth();
  const session = useLive(doc(db, "sessions", sessionId), `session-${sessionId}`);
  const s = session.data;
  const courseId = s?.courseId || null;
  const { course, sessions, enrolled, canSee, progress } = useCourseData(courseId);
  const video = useLive(s?.videoId && canSee ? doc(db, "videos", s.videoId) : null, s?.videoId && canSee ? `video-${s.videoId}` : null);

  const existing = progress.loading ? undefined : (progress.data || []).find((p) => p.videoId === s?.videoId) || null;
  const { onTick, flushNow } = useProgressWriter({ uid: user?.uid, video: video.data, session: s || {}, existing });

  if (session.loading || course.loading) return <PageSkeleton />;
  if (!s) return <div className="container page"><Empty>{t("common.notFound")}</Empty></div>;

  const list = sessions.data || [];
  const idx = list.findIndex((x) => x.id === s.id);
  const next = list.slice(idx + 1).find((x) => x.videoId || x.liveAt);
  const watermark = `${profile?.name || user.email || ""} · ${user.uid.slice(0, 6)}`;
  const live = liveState(s);
  const ready = recordingReady(s);
  const appOnly = s.appOnly !== false && !desktop;
  const BackIcon = document.documentElement.dir === "rtl" ? ArrowRight : ArrowLeft;
  const NextIcon = document.documentElement.dir === "rtl" ? ArrowLeft : ArrowRight;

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
    seek: t("player.seek"),
  };

  return (
    <div className="container page">
      <Link to={`/courses/${courseId}`} className="btn ghost sm" style={{ marginBlockEnd: 12 }}>
        <BackIcon aria-hidden="true" />
        {t("watch.back")}
      </Link>
      <div className="watch-layout">
        <div className="stack">
          {!canSee ? (
            <Notice tone="warn" action={<Link className="btn primary sm" to="/courses">{t("courses.request")}</Link>}>
              {t("course.notEnrolled")}
            </Notice>
          ) : s.liveAt && (live === "open" || !ready) ? (
            <>
              <LiveSection s={s} canSee={canSee} enrolled={enrolled} watermark={watermark} labels={labels} />
              {live === "ended" && <Empty>{t("live.recordingSoon")}</Empty>}
            </>
          ) : !video.data ? (
            video.loading ? <PageSkeleton /> : <Empty>{t("course.noVideo")}</Empty>
          ) : appOnly ? (
            <AppOnly />
          ) : isYoutubeVideo(s.videoId) ? (
            progress.loading ? <PageSkeleton /> : (
              <YoutubeRecording
                key={s.id}
                s={s}
                watermark={watermark}
                labels={labels}
                startAt={existing?.completed ? 0 : existing?.position || 0}
                onTick={onTick}
                onPause={flushNow}
              />
            )
          ) : (
            <SecureVideoPlayer
              src={`${VIDEO_BASE}/${video.data.r2Path || video.data.id}/master.m3u8`}
              getToken={(force) => auth.currentUser.getIdToken(force)}
              watermark={watermark}
              startAt={existing?.completed ? 0 : existing?.position || 0}
              onTick={onTick}
              onPause={flushNow}
              onEnded={flushNow}
              labels={labels}
              keyEndpoint={KEY_ENDPOINT}
            />
          )}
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
        </div>
        <aside className="stack">
          <Notice>
            <span className="row" style={{ gap: 6 }}><ShieldCheck aria-hidden="true" width={18} /> <strong>EGY STEM</strong></span>
            <p className="small" style={{ marginBlockStart: 6 }}>{t("watch.notice")}</p>
          </Notice>
          <div className="panel small">
            <span className="row" style={{ gap: 8 }}><Monitor aria-hidden="true" width={18} /> {desktop ? t("watch.desktopOn") : t("watch.desktopHint")}</span>
          </div>
          {enrolled && <p className="tiny muted">{t("ai.intro").replace("{assistant}", assistantName)}</p>}
        </aside>
      </div>
      {enrolled && <Assistant courseId={courseId} />}
    </div>
  );
}

export default Watch;
