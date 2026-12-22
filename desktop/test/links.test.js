const test = require("node:test");
const assert = require("node:assert/strict");
const { canOpenExternally } = require("../links");

test("Zoom, Meet and WhatsApp open in the browser", () => {
  for (const u of ["https://us05web.zoom.us/j/1", "https://meet.google.com/abc", "https://wa.me/20155"]) assert.equal(canOpenExternally(u), true, u);
});

test("YouTube, non-https and junk never do", () => {
  for (const u of ["https://www.youtube.com/watch?v=x", "https://youtu.be/x", "https://www.youtube-nocookie.com/embed/x", "http://zoom.us", "file:///c:/x", "nope"]) assert.equal(canOpenExternally(u), false, u);
});
