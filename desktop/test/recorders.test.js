const { test } = require("node:test");
const assert = require("node:assert/strict");
const { findRecorders } = require("../recorders");

const csv = [
  '"System Idle Process","0","Services","0","8 K"',
  '"chrome.exe","1234","Console","1","150,000 K"',
  '"obs64.exe","2222","Console","1","90,000 K"',
  '"OBS64.EXE","2223","Console","1","90,000 K"',
  '"Bandicam.exe","3333","Console","1","40,000 K"',
].join("\r\n");

test("finds recorders case-insensitively, once each", () => {
  assert.deepEqual(findRecorders(csv), ["Bandicam", "OBS Studio"]);
});

test("nothing running -> empty list; junk input is safe", () => {
  assert.deepEqual(findRecorders('"chrome.exe","1","Console","1","1 K"'), []);
  assert.deepEqual(findRecorders(""), []);
  assert.deepEqual(findRecorders(undefined), []);
});
