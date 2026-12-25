// Where a student is signed in: signIns/{uid} = { web: { [sid]: { id, name, seen } }, app: {...}, out: [sid] }.
// sid is the sign-in time inside the ID token (auth_time). Firebase signs it, so firestore.rules can tell
// which sign-in a request comes from, and courses open only for the ones listed here.
// `out` holds sign-ins an admin has ended: they can never come back, the student has to log in again.

/** One device at a time. The Windows player uses the browser's own sign-in (handoff), so together they are one. */
export const DEVICE_LIMIT = 1;
export const KINDS = ["web", "app"];

const ms = (t) => (t?.toMillis ? t.toMillis() : 0);
const REFRESH = 6 * 3_600_000; // how old "last seen" may get before it's written again

/** What this device should do: { state: "in" | "full" | "out", next? }. `next` is { web, app } to save. */
export function joinDevices(data, { sid, kind, id, name }, now = Date.now()) {
  if (data?.out?.includes(sid)) return { state: "out" };
  const all = listDevices(data);
  const mine = all.find((d) => d.sid === sid);
  // The same browser or computer signing in again takes its old place.
  const others = all.filter((d) => d.sid !== sid && d.id !== id);
  if (!mine && others.length >= DEVICE_LIMIT) return { state: "full" };
  if (mine && all.length <= DEVICE_LIMIT && now - ms(mine.seen) < REFRESH) return { state: "in" };
  // Lists from before the limit was one: the first device to open the site keeps the place.
  const entry = { [sid]: mine ? { id: mine.id, name: mine.name } : { id, name } };
  return { state: "in", next: { web: {}, app: {}, [mine?.kind || kind]: entry } };
}

const WEEK = 7 * 86_400_000;
/** When this student may next move the account to another device by themselves: 0 = now. Twice in any 7 days (firestore.rules). */
export const nextMove = (data, now = Date.now()) => {
  const free = ms(data?.moves?.prev) ? ms(data.moves.prev) + WEEK : 0;
  return free > now ? free : 0;
};

/** Is this sign-in on the list? */
export const isListed = (data, sid) => KINDS.some((kind) => data?.[kind]?.[sid]);

/** Everything signed in, for the admin's list: newest first. */
export const listDevices = (data) =>
  KINDS.flatMap((kind) => Object.entries(data?.[kind] || {}).map(([sid, x]) => ({ sid, kind, id: x.id, name: x.name, seen: x.seen })))
    .sort((a, b) => ms(b.seen) - ms(a.seen));

/** "Chrome · Windows", from what the browser says about itself. */
export function deviceName(ua, touchPoints = 0) {
  const os = /iPhone|iPod/.test(ua) ? "iPhone" : /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1) ? "iPad" : /Android/.test(ua) ? "Android"
    : /Windows/.test(ua) ? "Windows" : /CrOS/.test(ua) ? "Chromebook" : /Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "?";
  const app = /EGYSTEMApp\//.test(ua) ? "EGY STEM" : /Electron\//.test(ua) ? "EGY STEM Player" : /Edg/.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet"
    : /OPR\//.test(ua) ? "Opera" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Browser";
  return `${app} · ${os}`;
}
