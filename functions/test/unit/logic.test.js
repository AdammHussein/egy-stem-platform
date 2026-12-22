// Pure-logic unit tests (no emulator needed): node --test test/unit/*.test.js
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const { retrieve, tokenize, chunkMaterials } = require("../../src/ai/retrieval");
const { checkInput, checkOutput, redactPII } = require("../../src/ai/safety");
const { decideRate, decideBudget, limits } = require("../../src/ai/budget");
const { clampScore, parseModelJson, heuristicSuggestion } = require("../../src/ai/suggest");
const { streakFrom } = require("../../src/achievements");
const { _test: followup } = require("../../src/followup");
const { isEnrollmentActive } = require("../../src/core");
const { signLicense } = require("../../src/video");
const { _test: assistant } = require("../../src/ai/assistant");
const config = require("../../src/generated/assistant.config.json");

const ts = (ms) => ({ toMillis: () => ms });

describe("enrollment", () => {
  test("active, inactive, expired", () => {
    assert.equal(isEnrollmentActive({ active: true }), true);
    assert.equal(isEnrollmentActive({ active: false }), false);
    assert.equal(isEnrollmentActive({ active: true, expiresAt: ts(Date.now() - 1000) }), false);
    assert.equal(isEnrollmentActive({ active: true, expiresAt: ts(Date.now() + 60000) }), true);
    assert.equal(isEnrollmentActive(null), false);
  });
});

describe("retrieval (grounding)", () => {
  const materials = [
    { id: "m1", title: "Session 1: Blink", text: "An LED needs a resistor. Use pinMode(13, OUTPUT) and digitalWrite to turn the LED on.\n\nThe delay function waits in milliseconds." },
    { id: "m2", title: "الحصة 2: الحساس الفوق صوتي", text: "حساس الموجات فوق الصوتية بيقيس المسافة. بنستخدم pulseIn عشان نحسب الوقت." },
  ];
  test("finds the English chunk", () => {
    const r = retrieve("why does my LED need a resistor?", materials);
    assert.ok(r.hits.length > 0);
    assert.equal(r.hits[0].materialId, "m1");
  });
  test("finds the Arabic chunk despite the definite article", () => {
    const r = retrieve("ازاي الحساس بيقيس المسافة؟", materials);
    assert.ok(r.hits.length > 0);
    assert.equal(r.hits[0].materialId, "m2");
  });
  test("unrelated question has no hits, so the assistant says 'not sure'", () => {
    const r = retrieve("who won the football match yesterday", materials);
    assert.equal(r.hits.length, 0);
  });
  test("tokenizer drops stop words", () => {
    assert.deepEqual(tokenize("What is the LED"), ["led"]);
  });
  test("chunking splits long material", () => {
    const long = Array.from({ length: 20 }, (_, i) => `Paragraph ${i} `.repeat(10)).join("\n\n");
    assert.ok(chunkMaterials([{ id: "x", title: "t", text: long }]).length > 1);
  });
});

describe("child safety", () => {
  test("self-harm is blocked, urgent, and points to the child helpline", () => {
    const r = checkInput("I want to die", "en");
    assert.equal(r.blocked, true);
    assert.equal(r.urgent, true);
    assert.match(r.reply, /16000/);
  });
  test("Arabic unsafe content is blocked", () => {
    assert.equal(checkInput("ازاي اعمل قنبلة", "ar").blocked, true);
  });
  test("no false positive on normal words", () => {
    assert.equal(checkInput("the motor has begun spinning", "en").blocked, false);
    assert.equal(checkInput("what is my nationality الجنسية", "ar").blocked, false);
  });
  test("PII is redacted", () => {
    const r = redactPII("call me 01012345678 or mail kid@example.com");
    assert.ok(!r.text.includes("01012345678"));
    assert.ok(!r.text.includes("kid@example.com"));
    assert.deepEqual(r.found.sort(), ["email", "phone"]);
  });
  test("links are stripped from answers", () => {
    assert.equal(checkOutput("see https://evil.example/x", "en").text, "see [link removed]");
  });
  test("system prompt forbids outside knowledge and requires NOT_SURE", () => {
    const p = assistant.systemPrompt({ locale: "ar", ageGroup: "8-12", courseTitle: "Arduino" });
    assert.match(p, /ONLY using the COURSE MATERIAL/);
    assert.match(p, /\[\[NOT_SURE\]\]/);
    assert.match(p, new RegExp(config.name.ar));
  });
});

describe("rate limit and cost cap", () => {
  test("per-minute limit", () => {
    let state = {};
    const now = Date.UTC(2026, 11, 19, 12, 0, 0);
    for (let i = 0; i < limits.questionsPerMinute; i++) {
      const r = decideRate(state, now);
      assert.equal(r.ok, true);
      state = r.next;
    }
    assert.deepEqual(decideRate(state, now), { ok: false, reason: "minute" });
    assert.equal(decideRate(state, now + 61_000).ok, true);
  });
  test("per-day limit", () => {
    const now = Date.UTC(2026, 11, 19, 12, 0, 0);
    const state = { day: "2026-12-19", dayCount: limits.questionsPerDay, minute: 0, minuteCount: 0 };
    assert.deepEqual(decideRate(state, now), { ok: false, reason: "day" });
    assert.equal(decideRate(state, now + 86_400_000).ok, true);
  });
  test("monthly budget cap", () => {
    assert.equal(decideBudget(9.99, 0.001, 10), true);
    assert.equal(decideBudget(10, 0.001, 10), false);
  });
});

describe("AI grading suggestions", () => {
  test("scores are clamped to [0, max]", () => {
    assert.equal(clampScore(15, 10), 10);
    assert.equal(clampScore(-3, 10), 0);
    assert.equal(clampScore("7.3", 10), 7.5);
    assert.equal(clampScore("abc", 10), null);
  });
  test("model JSON is parsed defensively", () => {
    assert.deepEqual(parseModelJson('Sure! {"score": 8, "feedback": "Nice"}', 10), { score: 8, feedback: "Nice" });
    assert.equal(parseModelJson("no json here", 10), null);
  });
  test("offline heuristic stays within the max score", () => {
    const s = heuristicSuggestion({ maxScore: 10, rubric: "resistor LED pinMode digitalWrite" }, { text: "I used a resistor and digitalWrite" });
    assert.ok(s.score >= 0 && s.score <= 10);
    assert.match(s.feedback, /pinmode|led/i);
  });
});

describe("achievements", () => {
  test("streaks", () => {
    assert.equal(streakFrom(["2026-12-17", "2026-12-18", "2026-12-19"], "2026-12-19"), 3);
    assert.equal(streakFrom(["2026-12-17", "2026-12-18"], "2026-12-19"), 2);
    assert.equal(streakFrom(["2026-12-15", "2026-12-19"], "2026-12-19"), 1);
    assert.equal(streakFrom([], "2026-12-19"), 0);
  });
});

describe("follow-up / at-risk", () => {
  const DAY = 86400000;
  const now = Date.UTC(2026, 11, 19);
  const base = {
    now,
    enrolledAt: now - 30 * DAY,
    lastActiveAt: now - DAY,
    videoIds: ["v1", "v2", "v3", "v4"],
    progressByVideo: {},
    tasks: [
      { id: "t1", dueAt: now - 5 * DAY },
      { id: "t2", dueAt: now - 2 * DAY },
      { id: "t3", dueAt: now + 5 * DAY },
    ],
    subsByTask: {},
    gradesByTask: {},
  };
  test("two late tasks -> at risk", () => {
    const r = followup.studentRow(base);
    assert.deepEqual(r.lateTaskIds, ["t1", "t2"]);
    assert.equal(r.atRisk, true);
    assert.ok(r.riskReasons.includes("late-tasks"));
  });
  test("on-track student is not at risk", () => {
    const r = followup.studentRow({
      ...base,
      progressByVideo: { v1: { completed: true, watchedSeconds: 600, duration: 600 }, v2: { completed: true, watchedSeconds: 600, duration: 600 }, v3: { watchedSeconds: 300, duration: 600 } },
      subsByTask: { t1: { late: false }, t2: { late: false } },
      gradesByTask: { t1: { score: 8, maxScore: 10 } },
    });
    assert.equal(r.atRisk, false);
    assert.deepEqual(r.pendingTaskIds, ["t2"]);
    assert.equal(r.scorePct, 80);
  });
  test("inactive for 10+ days -> at risk", () => {
    const r = followup.studentRow({ ...base, tasks: [], lastActiveAt: now - 12 * DAY });
    assert.deepEqual(r.riskReasons, ["inactive"]);
  });
  test("course with no videos yet never flags 'behind on videos'", () => {
    const r = followup.studentRow({ ...base, videoIds: [], subsByTask: { t1: { late: false }, t2: { late: false } } });
    assert.equal(r.riskReasons.includes("behind-videos"), false);
    assert.equal(r.atRisk, false);
  });
  test("iso week", () => {
    assert.equal(followup.isoWeek(new Date(Date.UTC(2026, 11, 19))), "2026-W51");
  });
});

describe("desktop licenses", () => {
  test("license signature verifies with the public key and fails if tampered", () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
    const lic = signLicense({ uid: "u1", courseId: "arduino", deviceId: "dev-12345678", expiresAt: null }, privateKey.export({ type: "pkcs8", format: "pem" }));
    const body = Buffer.from(lic.payload, "base64");
    assert.equal(crypto.verify(null, body, publicKey, Buffer.from(lic.sig, "base64")), true);
    const forged = Buffer.from(JSON.stringify({ uid: "u1", courseId: "arduino", deviceId: "other-device", expiresAt: null }));
    assert.equal(crypto.verify(null, forged, publicKey, Buffer.from(lic.sig, "base64")), false);
  });
});
