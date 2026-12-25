import test from "node:test";
import assert from "node:assert/strict";
import { deviceName, joinDevices, listDevices, nextMove } from "../../shared/logic/devices.js";

const at = (n) => ({ toMillis: () => n });
const NOW = 1e12;
const x = (id, seen = NOW) => ({ id, name: id, seen: at(seen) });
const me = (over) => ({ sid: "9", kind: "web", id: "new", name: "Chrome", ...over });

test("one device fits, the second doesn't", () => {
  assert.deepEqual(joinDevices(undefined, me(), NOW), { state: "in", next: { web: { 9: { id: "new", name: "Chrome" } }, app: {} } });
  assert.equal(joinDevices({ web: { 1: x("a") } }, me(), NOW).state, "full");
  assert.equal(joinDevices({ web: { 1: x("a") } }, me({ kind: "app" }), NOW).state, "full");
});
test("the player with the browser's own sign-in is the same device", () => {
  const data = { web: { 9: x("browser") }, app: {} };
  assert.deepEqual(joinDevices(data, me({ kind: "app", id: "pc" }), NOW), { state: "in" });
  assert.deepEqual(joinDevices(data, me({ kind: "app", id: "pc" }), NOW + 7 * 3600000).next, { web: { 9: { id: "browser", name: "browser" } }, app: {} });
});
test("the same browser signing in again takes its old place", () => {
  assert.deepEqual(joinDevices({ web: { 2: x("new") } }, me(), NOW).next, { web: { 9: { id: "new", name: "Chrome" } }, app: {} });
});
test("with two on an old list, the first to open the site stays", () => {
  assert.deepEqual(joinDevices({ web: { 1: x("a"), 9: x("new") }, app: { 3: x("c") } }, me(), NOW).next, { web: { 9: { id: "new", name: "new" } }, app: {} });
});
test("an ended sign-in never comes back, even when there's room", () => {
  assert.deepEqual(joinDevices({ web: {}, app: {}, out: ["9"] }, me(), NOW), { state: "out" });
});
test("last seen is written again only after six hours", () => {
  assert.deepEqual(joinDevices({ web: { 9: x("new", NOW - 3600000) } }, me(), NOW), { state: "in" });
  assert.ok(joinDevices({ web: { 9: x("new", NOW - 7 * 3600000) } }, me(), NOW).next);
});
test("the admin's list is newest first", () => {
  assert.deepEqual(listDevices({ web: { 1: x("a", 1), 2: x("b", 3) }, app: { 3: x("c", 2) } }).map((d) => d.sid), ["2", "3", "1"]);
  assert.deepEqual(listDevices(undefined), []);
});
test("device names", () => {
  const w = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";
  assert.equal(deviceName(w), "Chrome · Windows");
  assert.equal(deviceName(`${w} Edg/140.0`), "Edge · Windows");
  assert.equal(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1"), "Safari · iPhone");
  assert.equal(deviceName("Mozilla/5.0 (Linux; Android 14; K) Chrome/140.0 Mobile Safari/537.36 EGYSTEMApp/1.0"), "EGY STEM · Android");
});
test("the account moves twice in seven days", () => {
  const D = 86400000;
  assert.equal(nextMove(undefined, NOW), 0);
  assert.equal(nextMove({ moves: { last: at(NOW - D), prev: null } }, NOW), 0);
  assert.equal(nextMove({ moves: { last: at(NOW - D), prev: at(NOW - 3 * D) } }, NOW), NOW + 4 * D);
  assert.equal(nextMove({ moves: { last: at(NOW - D), prev: at(NOW - 8 * D) } }, NOW), 0);
});
