// Small data helpers shared by pages.
export const enrollmentId = (uid, courseId) => `${uid}_${courseId}`;
export const submissionId = (taskId, uid) => `${taskId}_${uid}`;
export const progressId = (uid, videoId) => `${uid}_${videoId}`;

export function isEnrollmentActive(e, now = Date.now()) {
  if (!e || e.active !== true) return false;
  if (e.expiresAt && e.expiresAt.toMillis() <= now) return false;
  return true;
}

/** wa.me link for a number typed the Egyptian way (01…) or with its country code. */
export const whatsappLink = (n) => `https://wa.me/${String(n).replace(/\D/g, "").replace(/^00/, "").replace(/^0/, "20")}`;

export function toMillis(ts) {
  if (!ts) return 0;
  if (typeof ts === "number") return ts;
  return ts.toMillis ? ts.toMillis() : new Date(ts).getTime();
}

/** "watched" | "progress" | "none" for a session's video. */
export function sessionState(p) {
  if (!p) return "none";
  if (p.completed) return "watched";
  return p.watchedSeconds > 5 ? "progress" : "none";
}

export function taskStatus(task, submission, grade) {
  if (grade?.published) return "graded";
  if (submission) return "submitted";
  if (toMillis(task.dueAt) < Date.now()) return "late";
  return "notSubmitted";
}

/** datetime-local <input> value (Cairo time) <-> Date */
export function toLocalInput(ts) {
  const d = ts ? new Date(toMillis(ts)) : new Date(Date.now() + 7 * 86400000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const g = (t) => parts.find((p) => p.type === t).value;
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

export function fromLocalInput(v) {
  // Interpret the wall-clock value as Cairo time.
  const asUtc = new Date(`${v}:00Z`);
  const cairo = new Date(asUtc.toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  const utc = new Date(asUtc.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(asUtc.getTime() - (cairo.getTime() - utc.getTime()));
}

export function getDeviceId() {
  // The Desktop Player supplies a hardware-bound id (same PC = same id, even after reinstalling).
  if (typeof window !== "undefined" && window.egyDesktop?.deviceId) return window.egyDesktop.deviceId;
  try {
    let id = localStorage.getItem("egy_device_id");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("egy_device_id", id);
    }
    return id;
  } catch {
    return "storage-blocked-device";
  }
}

// Windows app installer, attached to the latest GitHub release.
export const PLAYER_DOWNLOAD_URL = "https://github.com/AdammHussein/egy-stem-platform/releases/latest/download/EGY-STEM-Player-Setup.exe";
// Android app, kept up to date by .github/workflows/mobile.yml.
export const ANDROID_APP_URL = "https://github.com/AdammHussein/egy-stem-platform/releases/download/android/EGY-STEM.apk";
export const WHATSAPP_URL = "https://wa.me/201554883300";
export const SITE_URL = import.meta.env.BASE_URL;
export const LOGO_URL = `${import.meta.env.BASE_URL}logo.png`;
/** The logo with the name beside it (top bar). */
export const LOGO_WIDE_URL = `${import.meta.env.BASE_URL}logo-wide.png`;
