import test from "node:test";
import assert from "node:assert/strict";
import { deviceName, joinDevices, listDevices } from "../../shared/logic/devices.js";

const at = (n) => ({ toMillis: () => n });
const NOW = 1e12;
const x = (id, seen = NOW) => ({ id, name: id, seen: at(seen) });
const me = (over) => ({ sid: "9", kind: "web", id: "new", name: "Chrome", ...over });

test("two browsers fit, the third doesn't", () => {
  assert.deepEqual(joinDevices(undefined, me(), NOW), { state: "in", next: { 9: { id: "new", name: "Chrome" } } });
  assert.deepEqual(Object.keys(joinDevices({ web: { 1: x("a") } }, me(), NOW).next), ["1", "9"]);
  assert.equal(joinDevices({ web: { 1: x("a"), 2: x("b") } }, me(), NOW).state, "full");
});
test("apps have their own two places", () => {
  assert.equal(joinDevices({ web: { 1: x("a"), 2: x("b") }, app: { 3: x("c") } }, me({ kind: "app" }), NOW).state, "in");
});
test("the same browser signing in again takes its old place", () => {
  assert.deepEqual(Object.keys(joinDevices({ web: { 1: x("a"), 2: x("new") } }, me(), NOW).next), ["1", "9"]);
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
