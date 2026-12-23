// Live classes: link parsing and the class time window. Pure functions (tested in live.test.js).
import { ATTEND_AFTER_MIN } from "../../../shared/logic/score.js";

const YT_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtube-nocookie.com", "youtube-nocookie.com"]);
const YT_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Accepts what an instructor pastes (a YouTube live/watch/share link, a Zoom or Google Meet link)
 * and returns { provider, url, youtubeId } or null if it isn't a valid https link.
 */
export function parseLiveUrl(raw) {
  let u;
  try {
    u = new URL(String(raw || "").trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.toLowerCase();
  const url = u.toString();

  if (YT_HOSTS.has(host)) {
    let id = null;
    if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
    else if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(live|embed|shorts)\/([^/?#]+)/);
      if (m) id = m[2];
    }
    return YT_ID.test(id || "") ? { provider: "youtube", url, youtubeId: id } : null;
  }
  if (host === "zoom.us" || host.endsWith(".zoom.us")) return { provider: "zoom", url, youtubeId: null };
  if (host === "meet.google.com") return { provider: "meet", url, youtubeId: null };
  return { provider: "other", url, youtubeId: null };
}

export const OPEN_BEFORE_MIN = 15; // the live page opens 15 minutes early
export const OPEN_AFTER_MIN = ATTEND_AFTER_MIN; // and stays open 30 minutes past the planned end

/** Attendance counts from the start time, not from when the page opens. */
export const attendanceOpen = (session, now = Date.now()) => liveState(session, now) === "open" && now >= (session.liveAt?.toMillis?.() ?? session.liveAt);

/** "none" | "upcoming" | "open" | "ended" for a session at time `now` (ms). */
export function liveState(session, now = Date.now()) {
  const at = session?.liveAt?.toMillis?.() ?? (typeof session?.liveAt === "number" ? session.liveAt : null);
  if (!at) return "none";
  const end = at + (Number(session.liveDurationMin) || 120) * 60_000;
  if (now < at - OPEN_BEFORE_MIN * 60_000) return "upcoming";
  if (now <= end + OPEN_AFTER_MIN * 60_000) return "open";
  return "ended";
}

// A YouTube recording is an ordinary video record named yt-{sessionId}, so progress and follow-up work
// on it. The record holds no link: the YouTube id stays in liveLinks/{sessionId} (enrolled students only).
export const youtubeVideoId = (sessionId) => `yt-${sessionId}`;
export const isYoutubeVideo = (videoId) => String(videoId || "").startsWith("yt-");

/** Can the session's recording be watched now? A YouTube live becomes its own recording once it ends. */
export function recordingReady(session, now = Date.now()) {
  if (!session?.videoId) return false;
  return !isYoutubeVideo(session.videoId) || !["upcoming", "open"].includes(liveState(session, now));
}

/** YouTube embed URL. Fullscreen and related videos off: the platform's own fullscreen keeps the watermark. */
export function youtubeEmbedUrl(id, { start = 0, origin = "" } = {}) {
  const p = new URLSearchParams({ rel: "0", playsinline: "1", fs: "0", controls: "0", disablekb: "1", iv_load_policy: "3", enablejsapi: "1" });
  if (origin) p.set("origin", origin);
  if (start > 5) p.set("start", String(Math.floor(start)));
  return `https://www.youtube-nocookie.com/embed/${id}?${p}`;
}
