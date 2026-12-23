// Where a student is signed in: signIns/{uid} = { web: { [sid]: { id, name, seen } }, app: {...}, out: [sid] }.
// sid is the sign-in time inside the ID token (auth_time). Firebase signs it, so firestore.rules can tell
// which sign-in a request comes from, and courses open only for the ones listed here.
// `out` holds sign-ins an admin has ended: they can never come back, the student has to log in again.

/** Browsers and apps are counted apart: lectures play only in the app, so one computer often needs both. */
export const DEVICE_LIMIT = 2;
export const KINDS = ["web", "app"];

const ms = (t) => (t?.toMillis ? t.toMillis() : 0);
const REFRESH = 6 * 3_600_000; // how old "last seen" may get before it's written again

/** What this device should do: { state: "in" | "full" | "out", next? }. `next` is the group to save. */
export function joinDevices(data, { sid, kind, id, name }, now = Date.now()) {
  if (data?.out?.includes(sid)) return { state: "out" };
  const group = data?.[kind] || {};
  if (group[sid] && now - ms(group[sid].seen) < REFRESH) return { state: "in" };
  // The same browser or computer signing in again takes its old place.
  const others = Object.entries(group).filter(([k, x]) => k !== sid && x.id !== id);
  if (others.length >= DEVICE_LIMIT) return { state: "full" };
  return { state: "in", next: { ...Object.fromEntries(others), [sid]: { id, name } } };
}

/** Everything signed in, for the admin's list: newest first. */
export const listDevices = (data) =>
  KINDS.flatMap((kind) => Object.entries(data?.[kind] || {}).map(([sid, x]) => ({ sid, kind, name: x.name, seen: x.seen })))
    .sort((a, b) => ms(b.seen) - ms(a.seen));

/** "Chrome · Windows", from what the browser says about itself. */
export function deviceName(ua, touchPoints = 0) {
  const os = /iPhone|iPod/.test(ua) ? "iPhone" : /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1) ? "iPad" : /Android/.test(ua) ? "Android"
    : /Windows/.test(ua) ? "Windows" : /CrOS/.test(ua) ? "Chromebook" : /Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "?";
  const app = /EGYSTEMApp\//.test(ua) ? "EGY STEM" : /Electron\//.test(ua) ? "EGY STEM Player" : /Edg/.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet"
    : /OPR\//.test(ua) ? "Opera" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Browser";
  return `${app} · ${os}`;
}
