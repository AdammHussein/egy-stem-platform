// End-to-end tests against the Auth + Firestore + Functions emulators.
// Run: npm run test:integration
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import admin from "firebase-admin";
import { Timestamp } from "firebase-admin/firestore";

const PROJECT = "demo-egy-stem";
process.env.GCLOUD_PROJECT = PROJECT;
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099";
const FN = `http://127.0.0.1:5001/${PROJECT}/us-central1`;

admin.initializeApp({ projectId: PROJECT });
const db = admin.firestore();
const users = {};

async function makeUser(key, { role, ageGroup = "18+" } = {}) {
  const email = `${key}@test.egystem`;
  const u = await admin.auth().createUser({ email, password: "secret123", displayName: key });
  if (role) await admin.auth().setCustomUserClaims(u.uid, { role });
  await db.doc(`users/${u.uid}`).set({ name: `${key} Test`, locale: "en", ageGroup, leaderboardOptIn: false, createdAt: Timestamp.now() });
  const r = await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "secret123", returnSecureToken: true }),
  });
  const j = await r.json();
  users[key] = { uid: u.uid, token: j.idToken };
  return users[key];
}

const getKey = (videoId, { token, device = "device-aaaa-0001" } = {}) =>
  fetch(`${FN}/getKey?v=${videoId}`, {
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(device ? { "X-Device-Id": device } : {}) },
  });

async function callable(name, data, token) {
  const r = await fetch(`${FN}/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ data }),
  });
  return r.json();
}

const enroll = (uid, courseId, extra = {}) =>
  db.doc(`enrollments/${uid}_${courseId}`).set({ uid, courseId, active: true, expiresAt: null, createdAt: Timestamp.now(), ...extra });

before(async () => {
  const s = Date.now();
  await Promise.all([
    makeUser("alice"), makeUser("bob"), makeUser("carol"), makeUser("erin"), makeUser("dave"),
    makeUser("kid", { ageGroup: "8-12" }),
    makeUser("teacher", { role: "instructor" }), makeUser("boss", { role: "admin" }),
  ]);
  await db.doc("courses/arduino").set({ title: { en: "Arduino", ar: "أردوينو" }, published: true, instructorIds: [users.teacher.uid], order: 1 });
  await db.doc("videos/v1").set({ courseId: "arduino", title: "S1", r2Path: "arduino-s1" });
  await db.doc("videoKeys/v1").set({ keyHex: "00112233445566778899aabbccddeeff" });
  await db.doc("courseKeys/arduino").set({ keyHex: "ab".repeat(32) });
  await Promise.all([
    enroll(users.alice.uid, "arduino"),
    enroll(users.carol.uid, "arduino"),
    enroll(users.dave.uid, "arduino"),
    enroll(users.kid.uid, "arduino"),
    enroll(users.erin.uid, "arduino", { expiresAt: Timestamp.fromMillis(Date.now() - 86400000) }),
  ]);
  console.log(`seeded in ${Date.now() - s} ms`);
});

after(async () => {
  await admin.app().delete();
});

describe("getKey (web player key endpoint)", () => {
  test("no login -> 401, forged token -> 401", async () => {
    assert.equal((await getKey("v1")).status, 401);
    assert.equal((await getKey("v1", { token: "garbage" })).status, 401);
  });
  test("non-enrolled student -> 403", async () => {
    const r = await getKey("v1", { token: users.bob.token });
    assert.equal(r.status, 403);
    assert.equal(await r.text(), "not enrolled");
  });
  test("expired enrollment -> 403", async () => {
    assert.equal((await getKey("v1", { token: users.erin.token })).status, 403);
  });
  test("enrolled student gets the 16-byte key, not cacheable", async () => {
    const r = await getKey("v1", { token: users.alice.token });
    assert.equal(r.status, 200);
    assert.match(r.headers.get("cache-control"), /no-store/);
    const buf = Buffer.from(await r.arrayBuffer());
    assert.equal(buf.length, 16);
    assert.equal(buf.toString("hex"), "00112233445566778899aabbccddeeff");
  });
  test("bad input -> 400 / unknown video -> 404", async () => {
    assert.equal((await getKey("v1", { token: users.alice.token, device: "" })).status, 400);
    assert.equal((await getKey("../etc", { token: users.alice.token })).status, 400);
    assert.equal((await getKey("nope", { token: users.alice.token })).status, 404);
  });
  test("instructor of the course gets the key without using device slots", async () => {
    assert.equal((await getKey("v1", { token: users.teacher.token, device: "teacher-dev-0001" })).status, 200);
  });
});

describe("device limit (2 per student)", () => {
  test("a third device is rejected; known devices keep working; admin reset frees slots", async () => {
    const t = users.carol.token;
    assert.equal((await getKey("v1", { token: t, device: "carol-laptop-01" })).status, 200);
    assert.equal((await getKey("v1", { token: t, device: "carol-phone-002" })).status, 200);
    const third = await getKey("v1", { token: t, device: "carol-friend-03" });
    assert.equal(third.status, 403);
    assert.equal(await third.text(), "device limit reached");
    assert.equal((await getKey("v1", { token: t, device: "carol-laptop-01" })).status, 200);

    const denied = await callable("resetDevices", { uid: users.carol.uid }, users.carol.token);
    assert.equal(denied.error?.status, "PERMISSION_DENIED");
    const ok = await callable("resetDevices", { uid: users.carol.uid }, users.boss.token);
    assert.equal(ok.result?.ok, true);
    assert.equal((await getKey("v1", { token: t, device: "carol-friend-03" })).status, 200);
  });
  test("desktop player key uses the same enrollment + device checks", async () => {
    const post = (token, deviceId) =>
      fetch(`${FN}/playerKey`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ courseId: "arduino", deviceId }),
      });
    assert.equal((await post(users.bob.token, "bob-desktop-01")).status, 403);
    const r = await post(users.dave.token, "dave-desktop-01");
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(Buffer.from(j.keyB64, "base64").length, 32);
    assert.match(j.watermark, /dave Test/);
  });
});

describe("roles and enrollments from the database", () => {
  test("a freshly enrolled student gets the key; a switched-off one doesn't", async () => {
    await enroll(users.bob.uid, "arduino");
    assert.equal((await getKey("v1", { token: users.bob.token, device: "bob-device-0001" })).status, 200);
    await db.doc(`roles/${users.bob.uid}`).set({ role: "student", disabled: true });
    assert.equal((await getKey("v1", { token: users.bob.token, device: "bob-device-0001" })).status, 403);
  });
});
