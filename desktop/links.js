// Links in and out of the Player.
const YOUTUBE = /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/i;

/** https only, and never YouTube: a protected video must not reopen in a window that can be recorded. */
function canOpenExternally(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !YOUTUBE.test(u.hostname);
  } catch {
    return false;
  }
}

const PROTOCOL = "egystem";

/** Session id from the program's arguments, e.g. egystem://watch/abc123. Anything else is ignored. */
function findSession(argv) {
  for (const a of argv) {
    const m = /^egystem:\/\/watch\/([A-Za-z0-9_-]{1,80})\/?$/.exec(a);
    if (m) return m[1];
  }
  return null;
}

/** The website's player page: one lecture, or the "open a lecture" screen without an id. */
const playerUrl = (appUrl, sessionId) => new URL(`player${sessionId ? `/${sessionId}` : ""}`, appUrl).href;

module.exports = { canOpenExternally, findSession, playerUrl, PROTOCOL };
