const test = require("node:test");
const assert = require("node:assert/strict");
const { canOpenExternally } = require("../links");

test("Zoom, Meet and WhatsApp open in the browser", () => {
  for (const u of ["https://us05web.zoom.us/j/1", "https://meet.google.com/abc", "https://wa.me/20155"]) assert.equal(canOpenExternally(u), true, u);
});

test("YouTube, non-https and junk never do", () => {
  for (const u of ["https://www.youtube.com/watch?v=x", "https://youtu.be/x", "https://www.youtube-nocookie.com/embed/x", "http://zoom.us", "file:///c:/x", "nope"]) assert.equal(canOpenExternally(u), false, u);
});

const { findSession, playerUrl } = require("../links");
test("egystem:// links open one lecture; anything else is ignored", () => {
  assert.equal(findSession(["app.exe", "--flag", "egystem://watch/arduino-s1"]), "arduino-s1");
  assert.equal(findSession(["egystem://watch/abc/"]), "abc");
  for (const bad of ["egystem://watch/../admin", "egystem://admin", "egystem://watch/a?x=1", "https://watch/abc"]) {
    assert.equal(findSession([bad]), null, bad);
  }
});
test("the player only ever loads the player page", () => {
  assert.equal(playerUrl("https://x.github.io/site/", "abc"), "https://x.github.io/site/player/abc");
  assert.equal(playerUrl("https://x.github.io/site/", null), "https://x.github.io/site/player");
});
