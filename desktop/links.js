// Which links the Player may hand to the normal browser.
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

module.exports = { canOpenExternally };
