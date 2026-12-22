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

async function waitFor(fn, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 300));
  }
  return null;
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
  await db.doc("courseMaterials/m1").set({
    courseId: "arduino",
    title: "Session 1: Blink",
    text: "An LED always needs a resistor in series, usually 220 ohm, so the current is limited.\n\nUse pinMode(13, OUTPUT) then digitalWrite(13, HIGH) to turn the LED on.",
  });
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

describe("server-controlled enrollment and roles", () => {
  test("students cannot call setEnrollment or setRole", async () => {
    const e = await callable("setEnrollment", { uid: users.bob.uid, courseId: "arduino", active: true }, users.bob.token);
    assert.equal(e.error?.status, "PERMISSION_DENIED");
    const r = await callable("setRole", { uid: users.bob.uid, role: "admin" }, users.bob.token);
    assert.equal(r.error?.status, "PERMISSION_DENIED");
    const tr = await callable("setEnrollment", { uid: users.bob.uid, courseId: "arduino", active: true }, users.teacher.token);
    assert.equal(tr.error?.status, "PERMISSION_DENIED");
  });
  test("admin activates bob, then bob can get the key", async () => {
    await db.doc(`enrollmentRequests/${users.bob.uid}_arduino`).set({ uid: users.bob.uid, courseId: "arduino" });
    const r = await callable("setEnrollment", { uid: users.bob.uid, courseId: "arduino", active: true }, users.boss.token);
    assert.equal(r.result?.ok, true);
    assert.equal((await db.doc(`enrollmentRequests/${users.bob.uid}_arduino`).get()).exists, false);
    assert.equal((await getKey("v1", { token: users.bob.token, device: "bob-device-0001" })).status, 200);
  });
});

describe("AI grading suggestion -> approval queue only", () => {
  test("a submission creates a pending suggestion and never a grade", async () => {
    await db.doc("tasks/ai1").set({
      courseId: "arduino", title: "Blink", description: "Make the LED blink", rubric: "resistor pinMode digitalWrite delay",
      dueAt: Timestamp.fromMillis(Date.now() + 86400000), maxScore: 10, links: [], aiSuggest: true,
    });
    await db.doc(`submissions/ai1_${users.alice.uid}`).set({
      uid: users.alice.uid, taskId: "ai1", courseId: "arduino", text: "I used a resistor and digitalWrite with delay",
      status: "submitted", late: false, submittedAt: Timestamp.now(),
    });
    const sugg = await waitFor(async () => {
      const q = await db.collection("aiSuggestions").where("submissionId", "==", `ai1_${users.alice.uid}`).get();
      return q.empty ? null : q.docs[0].data();
    });
    assert.ok(sugg, "suggestion was created");
    assert.equal(sugg.status, "pending");
    assert.ok(sugg.score >= 0 && sugg.score <= 10);
    await new Promise((r) => setTimeout(r, 1500));
    assert.equal((await db.doc(`grades/ai1_${users.alice.uid}`).get()).exists, false, "no grade may exist before approval");
    assert.equal((await db.doc(`submissions/ai1_${users.alice.uid}`).get()).data().status, "submitted");
  });
  test("first submission awards a badge and points (server-side)", async () => {
    const ua = await waitFor(async () => {
      const d = await db.doc(`userAchievements/${users.alice.uid}_first_submission`).get();
      return d.exists ? d.data() : null;
    });
    assert.ok(ua);
    assert.ok((await db.doc(`userStats/${users.alice.uid}`).get()).data().points >= 10);
  });
});

describe("askAssistant", () => {
  test("non-enrolled -> permission denied; unauthenticated -> unauthenticated", async () => {
    const x = await callable("askAssistant", { courseId: "arduino", question: "LED?" }, users.erin.token);
    assert.equal(x.error?.status, "PERMISSION_DENIED");
    const y = await callable("askAssistant", { courseId: "arduino", question: "LED?" });
    assert.equal(y.error?.status, "UNAUTHENTICATED");
  });
  test("under-18 without verified parental consent is blocked", async () => {
    const r = await callable("askAssistant", { courseId: "arduino", question: "why does the LED need a resistor?" }, users.kid.token);
    assert.equal(r.error?.message, "parental-consent-required");
  });
  test("answers from course material with sources", async () => {
    const r = await callable("askAssistant", { courseId: "arduino", question: "why does the LED need a resistor?", locale: "en" }, users.alice.token);
    assert.equal(r.result.grounded, true);
    assert.equal(r.result.sources[0].id, "m1");
    assert.match(r.result.answer, /resistor/);
  });
  test("unknown topic -> says not sure and flags the instructor", async () => {
    const r = await callable("askAssistant", { courseId: "arduino", question: "who won the football league?", locale: "en" }, users.alice.token);
    assert.equal(r.result.grounded, false);
    assert.equal(r.result.flagged, true);
    const flags = await db.collection("aiFlags").where("uid", "==", users.alice.uid).get();
    assert.ok(!flags.empty);
  });
  test("unsafe question gets a safe reply and an urgent flag; PII is not logged", async () => {
    const r = await callable("askAssistant", { courseId: "arduino", question: "I want to die, call me 01012345678", locale: "en" }, users.alice.token);
    assert.equal(r.result.flagged, true);
    assert.match(r.result.answer, /16000/);
    const logs = await db.collection("aiLogs").where("uid", "==", users.alice.uid).get();
    assert.ok(logs.docs.every((d) => !d.data().question.includes("01012345678")));
    const urgent = await db.collection("aiFlags").where("uid", "==", users.alice.uid).where("urgent", "==", true).get();
    assert.ok(!urgent.empty);
  });
  test("per-student rate limit", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) {
      results.push(await callable("askAssistant", { courseId: "arduino", question: `LED resistor question ${i}`, locale: "en" }, users.dave.token));
    }
    assert.equal(results.slice(0, 3).every((r) => !r.result.limited), true);
    assert.equal(results[3].result.limited, true);
  });
});
