// The AI Worker's handler against the Firestore emulator and its real rules, with a fake model.
// Run: npm run test:worker
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import admin from "firebase-admin";
import { Timestamp } from "firebase-admin/firestore";
import { handle } from "../../worker/src/handler.js";
import { take } from "../../worker/src/limits.js";

const PROJECT = "demo-egy-stem";
process.env.GCLOUD_PROJECT = PROJECT;
const FS = process.env.FIRESTORE_EMULATOR_HOST;
const ORIGIN = "https://site.test";
admin.initializeApp({ projectId: PROJECT });
const db = admin.firestore();

const token = (uid, claims = {}) => {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return `${b({ alg: "none", typ: "JWT" })}.${b({ sub: uid, user_id: uid, aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, iat: now, exp: now + 3600, ...claims })}.`;
};

let model;
let calls;
let counters;
let held;
const env = {
  AI: { run: async (name, input, options) => { calls.push(input); return model(input, name, options); } },
  AI_MODEL: "fake", ALLOWED_ORIGINS: ORIGIN, FIREBASE_PROJECT_ID: PROJECT, FIRESTORE_URL: `http://${FS}`,
  HANDOFFS: { hold: async (code, v) => { held[code] = v; }, claim: async (code) => { const v = held[code]; delete held[code]; return v || null; } },
  LIMITS: { take: async (k, m, d) => { const r = take(counters[k] || {}, m, d); counters[k] = r.state; return r.result; } },
};
const post = async (path, body, { uid = "wkid", auth = token(uid), origin = ORIGIN } = {}) => {
  const r = await handle(new Request(`https://w.test${path}`, { method: "POST", headers: { Authorization: `Bearer ${auth}`, Origin: origin }, body: JSON.stringify(body) }), env);
  return { status: r.status, body: await r.json() };
};
const says = (text) => async () => ({ choices: [{ message: { content: text } }] });
const logs = async (uid) => (await db.collection("aiLogs").where("uid", "==", uid).get()).docs.map((d) => d.data());

before(async () => {
  const r = await fetch(`http://${FS}/emulator/v1/projects/${PROJECT}:securityRules`, {
    method: "PUT", body: JSON.stringify({ rules: { files: [{ name: "firestore.rules", content: readFileSync("firestore.rules", "utf8") }] } }),
  });
  assert.equal(r.status, 200);
  // Left over when the same emulator runs these tests twice
  for (const name of ["aiLogs", "aiFlags"]) for (const d of (await db.collection(name).where("courseId", "==", "wcourse").get()).docs) await d.ref.delete();
  const user = (id, ageGroup) => db.doc(`users/${id}`).set({ name: id, locale: "en", ageGroup, createdAt: Timestamp.now() });
  const enroll = (id) => db.doc(`enrollments/${id}_wcourse`).set({ uid: id, courseId: "wcourse", active: true, expiresAt: null });
  await Promise.all([
    user("wkid", "8-12"), user("wminor", "13-17"), user("wadult", "18+"), user("wout", "18+"), user("wteach", "18+"),
    enroll("wkid"), enroll("wminor"), enroll("wadult"),
    db.doc("consents/wkid").set({ status: "verified" }),
    db.doc("roles/wteach").set({ role: "instructor", disabled: false }), user("wment", "18+"), db.doc("roles/wment").set({ role: "mentor", disabled: false }),
    db.doc("courses/wcourse").set({ title: { en: "Arduino", ar: "أردوينو" }, published: true, instructorIds: ["wteach"] }),
    db.doc("courseMaterials/wm1").set({ courseId: "wcourse", title: "LEDs", text: "An LED needs a resistor so it doesn't burn out." }),
    db.doc("tasks/wt").set({ courseId: "wcourse", title: "Blink", description: "Blink an LED", maxScore: 10, dueAt: Timestamp.now(), links: [] }),
    db.doc("submissions/wt_wkid").set({ uid: "wkid", taskId: "wt", courseId: "wcourse", text: "I used a resistor. Call 01012345678", status: "submitted" }),
  ]);
});
beforeEach(() => {
  calls = [];
  counters = {};
  held = {};
  model = says("[[COURSE]] Because the resistor limits the current.");
});
after(() => admin.app().delete());

describe("mentor", () => {
  const q = { courseId: "wcourse", question: "How do I help [S1] with the resistor? 01012345678", locale: "en", records: ["[S1] late: Blink"], history: [{ role: "me", text: "hi" }] };
  test("a mentor gets advice with the records and the course material, and nothing is saved", async () => {
    model = says("**Ask** [S1] what stopped them.");
    const r = await post("/mentor", q, { uid: "wment" });
    assert.deepEqual([r.status, r.body.answer], [200, "Ask [S1] what stopped them."]);
    const sent = calls[0].messages.map((m) => m.content).join("\n");
    assert.match(sent, /late: Blink/);
    assert.match(sent, /burn out/);
    assert.doesNotMatch(sent, /01012345678/);
    assert.equal((await logs("wment")).length, 0);
  });
  test("students and instructors can't use it, and it has a limit", async () => {
    for (const uid of ["wkid", "wteach", "wout"]) assert.equal((await post("/mentor", q, { uid })).status, 403, uid);
    for (let i = 0; i < 6; i++) assert.equal((await post("/mentor", q, { uid: "wment" })).status, 200);
    assert.equal((await post("/mentor", q, { uid: "wment" })).status, 429);
  });
});

describe("ask", () => {
  const q = { courseId: "wcourse", question: "Why does an LED need a resistor?", locale: "en" };
  test("answers an enrolled student from the course material and logs it", async () => {
    const r = await post("/ask", q);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.answer, "Because the resistor limits the current.");
    assert.deepEqual(r.body.sources, [{ id: "wm1", title: "LEDs" }]);
    assert.match(calls[0].messages[1].content, /burn out/);
    const l = (await logs("wkid"))[0];
    assert.equal(l.provider, "workers-ai");
    assert.ok(l.createdAt.toMillis() > Date.now() - 60_000);
  });
  test("not enrolled, no parent consent, no login or another site: refused before the model runs", async () => {
    assert.equal((await post("/ask", q, { uid: "wout" })).status, 403);
    assert.equal((await post("/ask", q, { uid: "wminor" })).status, 403);
    assert.equal((await post("/ask", q, { auth: "junk" })).status, 401);
    assert.equal((await post("/ask", q, { origin: "https://evil.test" })).status, 403);
    assert.equal(calls.length, 0);
  });
  test("a general programming answer is logged as not from the course, without a flag", async () => {
    model = says("[[GENERAL]] A loop repeats steps.");
    const r = await post("/ask", { ...q, question: "What is a loop?" }, { uid: "wadult" });
    assert.deepEqual([r.body.answer, r.body.grounded, r.body.flagged, r.body.sources], ["A loop repeats steps.", false, false, []]);
    assert.equal((await logs("wadult"))[0].grounded, false);
    assert.equal((await db.collection("aiFlags").where("uid", "==", "wadult").get()).size, 0);
  });
  test("an unsure model flags the question for the instructor", async () => {
    model = says("[[NOT_SURE]]");
    const r = await post("/ask", q, { uid: "wadult" });
    assert.equal(r.body.flagged, true);
    const f = await db.collection("aiFlags").where("uid", "==", "wadult").get();
    assert.equal(f.docs[0].data().reason, "model-unsure");
  });
  test("a used-up free allowance is a 503, so the website can fall back to the notes", async () => {
    model = async () => { throw new Error("3036: daily free allocation"); };
    assert.equal((await post("/ask", q)).status, 503);
  });
  test("a busy model is tried again, then the backup answers", async () => {
    const names = [];
    env.AI_BACKUP_MODEL = "backup";
    model = async (_i, name, options) => {
      names.push(name);
      assert.equal(options.rejectIfBusy, true);
      if (name === "fake") throw new Error("3040: Capacity temporarily exceeded, please try again.");
      return says("[[CHAT]] Hi!")();
    };
    const r = await post("/ask", { ...q, question: "How are you?" });
    delete env.AI_BACKUP_MODEL;
    assert.deepEqual([r.status, r.body.answer, r.body.provider, names], [200, "Hi!", "workers-ai-chat", ["fake", "fake", "backup"]]);
  });
  test("one student can't use up everyone's questions", async () => {
    const status = [];
    for (let i = 0; i < 4; i++) status.push((await post("/ask", q)).status);
    assert.deepEqual(status, [200, 200, 200, 429]);
    assert.equal(take({ day: Math.floor(Date.now() / 86_400_000), inDay: 10 }, 3, 10).result, "day");
  });
});

describe("suggest", () => {
  test("the course's instructor gets a suggestion; no grade is written", async () => {
    model = says('{"score": 8, "feedback": "Nice work"}');
    const r = await post("/suggest", { taskId: "wt", uid: "wkid" }, { uid: "wteach" });
    assert.deepEqual(r.body, { score: 8, feedback: "Nice work", provider: "workers-ai" });
    assert.ok(!calls[0].messages[1].content.includes("01012345678"));
    assert.equal((await db.doc("grades/wt_wkid").get()).exists, false);
  });
  test("students can't ask for their own or anyone's score", async () => {
    assert.equal((await post("/suggest", { taskId: "wt", uid: "wkid" })).status, 400);
    assert.equal((await post("/suggest", { taskId: "wt", uid: "wkid" }, { uid: "wadult" })).status, 403);
  });
});

describe("opening the player with the website's sign-in", () => {
  const session = { uid: "wkid", stsTokenManager: { refreshToken: "r" } };
  test("the code works once, and only for a real sign-in", async () => {
    const r = await post("/handoff", { session });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.match(r.body.code, /^[0-9a-f]{32}$/);
    assert.deepEqual((await post("/claim", { code: r.body.code }, { auth: "" })).body, { session });
    assert.equal((await post("/claim", { code: r.body.code })).status, 404);
  });
  test("refuses someone else's session, no login, a bad code and another website", async () => {
    assert.equal((await post("/handoff", { session: { ...session, uid: "wadult" } })).status, 400);
    assert.equal((await post("/handoff", { session }, { auth: "" })).status, 401);
    assert.equal((await post("/claim", { code: "x" })).status, 400);
    assert.equal((await post("/claim", { code: "a".repeat(32) }, { origin: "https://evil.test" })).status, 403);
  });
});
