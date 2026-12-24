// Pure-logic tests (no emulator): npm run test:unit
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { retrieve, tokenize, chunkMaterials } from "../../shared/logic/retrieval.js";
import { checkInput, checkOutput, redactPII } from "../../shared/logic/safety.js";
import { isFilesOnly, clampScore, parseModelJson, heuristicSuggestion } from "../../shared/logic/grading.js";
import { bestStreak, earnedBadges } from "../../shared/logic/badges.js";
import { studentRow } from "../../shared/logic/followup.js";
import { answerQuestion, isGeneral, NOT_SURE, systemPrompt } from "../../shared/logic/assistant.js";
import config from "../../shared/assistant.config.json" with { type: "json" };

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
  test("a rude answer never reaches a student", () => {
    assert.equal(checkOutput("That is a stupid question", "en").ok, false);
    assert.equal(checkOutput("إنت غبي", "ar").ok, false);
    assert.equal(checkOutput("الدايرة محتاجة مقاومة، وسؤالك جميل", "ar").ok, true);
    assert.match(systemPrompt({ locale: "en", ageGroup: "8-12", courseTitle: "A" }), /Never insult/);
  });
  test("Farida answers under her own name", () => {
    const p = systemPrompt({ locale: "ar", ageGroup: "8-12", courseTitle: "A", buddy: "farida" });
    assert.match(p, new RegExp(config.farida.name.ar));
    assert.match(p, /as a girl/);
  });
  test("system prompt marks general answers, keeps mains electricity out and requires NOT_SURE", () => {
    const p = systemPrompt({ locale: "ar", ageGroup: "8-12", courseTitle: "Arduino" });
    assert.match(p, /\[\[GENERAL\]\]/);
    assert.match(p, /Never explain working with wall or mains electricity/);
    assert.match(p, /\[\[NOT_SURE\]\]/);
    assert.match(p, new RegExp(config.name.ar));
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
  test("best streak", () => {
    assert.equal(bestStreak(["2026-12-17", "2026-12-18", "2026-12-19"]), 3);
    assert.equal(bestStreak(["2026-12-31", "2027-01-01", "2026-12-20", "2027-01-01"]), 2);
    assert.equal(bestStreak([]), 0);
  });
  test("badges come only from the student's records", () => {
    assert.deepEqual(earnedBadges({}), { earned: [], points: 0 });
    const r = earnedBadges({
      submissions: [{ taskId: "t1" }],
      grades: [{ taskId: "t1", score: 10, maxScore: 10 }],
      progress: [{ videoId: "v1", completed: true }, { videoId: "v2", completed: false }],
      days: ["2026-12-17", "2026-12-18", "2026-12-19"],
      courses: [{ courseId: "a", videoIds: ["v1"], taskIds: ["t1"] }, { courseId: "b", videoIds: ["v2"], taskIds: [] }, { courseId: "empty", videoIds: [], taskIds: [] }],
    });
    assert.deepEqual(r.earned.map((b) => b.id), ["first_submission", "first_session", "first_full_score", "streak_3", "course_complete"]);
    assert.equal(r.points, 10 + 10 + 20 + 15 + 100);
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
    const r = studentRow(base);
    assert.deepEqual(r.lateTaskIds, ["t1", "t2"]);
    assert.equal(r.atRisk, true);
    assert.ok(r.riskReasons.includes("late-tasks"));
  });
  test("on-track student is not at risk", () => {
    const r = studentRow({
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
    const r = studentRow({ ...base, tasks: [], lastActiveAt: now - 12 * DAY });
    assert.deepEqual(r.riskReasons, ["inactive"]);
  });
  test("a student who joined today is not 'behind on videos'; one who joined weeks ago is", () => {
    const s = { ...base, subsByTask: { t1: { late: false }, t2: { late: false } }, progressByVideo: {} };
    assert.equal(studentRow({ ...s, enrolledAt: now }).atRisk, false);
    assert.deepEqual(studentRow({ ...s, enrolledAt: now - 20 * DAY }).riskReasons, ["behind-videos"]);
  });
  test("course with no videos yet never flags 'behind on videos'", () => {
    const r = studentRow({ ...base, videoIds: [], subsByTask: { t1: { late: false }, t2: { late: false } } });
    assert.equal(r.riskReasons.includes("behind-videos"), false);
    assert.equal(r.atRisk, false);
  });
});

describe("assistant answers", () => {
  const base = { locale: "en", ageGroup: "8-12", courseTitle: "Arduino", materials: [{ id: "m1", title: "LEDs", text: "An LED needs a resistor so it doesn't burn out." }] };
  test("notes mode quotes the course material and names its source", async () => {
    const r = await answerQuestion({ ...base, raw: "Why does an LED need a resistor?" });
    assert.equal(r.grounded, true);
    assert.match(r.answer, /burn out/);
    assert.deepEqual(r.sources, [{ id: "m1", title: "LEDs" }]);
  });
  test("notes mode flags a topic outside the course", async () => {
    const r = await answerQuestion({ ...base, raw: "Who won the football match?" });
    assert.equal(r.answer, NOT_SURE.en);
    assert.deepEqual(r.flag, { reason: "no-material", urgent: false });
  });
  test("an Arabic question reaches the model with English notes, although no word matches", async () => {
    let seen = "";
    const r = await answerQuestion({ ...base, locale: "ar", raw: "ليه اللمبة محتاجة مقاومة؟", complete: async (p) => { seen = p.user; return "[[COURSE]] عشان ما تتحرقش."; } });
    assert.match(seen, /burn out/);
    assert.equal(r.grounded, true);
  });
  test("a general programming answer is marked as not from the course, and isn't sent to the instructor", async () => {
    for (const materials of [base.materials, []]) {
      const r = await answerQuestion({ ...base, materials, raw: "What is a for loop?", complete: async () => "[[GENERAL]] A **loop** repeats steps." });
      assert.equal(r.answer, "A loop repeats steps.");
      assert.deepEqual([r.grounded, r.flagged, r.sources, r.flag, isGeneral(r)], [false, false, [], undefined, true]);
    }
  });
  test("small talk is friendly, isn't labelled as knowledge and doesn't bother the instructor", async () => {
    const r = await answerQuestion({ ...base, raw: "How are you?", provider: "ai", complete: async () => "[[CHAT]] I'm great, thanks!" });
    assert.deepEqual([r.answer, r.provider, r.flagged, r.grounded, isGeneral(r)], ["I'm great, thanks!", "ai-chat", false, false, false]);
    for (const [raw, locale] of [["Hello!", "en"], ["إزيك؟", "ar"], ["السلام عليكم", "ar"]]) {
      const n = await answerQuestion({ ...base, raw, locale }); // without the AI too
      assert.deepEqual([n.flagged, isGeneral(n)], [false, false]);
    }
  });
  test("the model sees the last few messages, without personal details", async () => {
    let seen = "";
    const history = [{ role: "me", text: "old" }, { role: "bot", text: "old answer" }, { role: "me", text: "What is a resistor? I'm 01012345678" }, { role: "bot", text: "It limits current." }, { role: "me", text: "ok" }, { role: "x", text: "no" }, null];
    await answerQuestion({ ...base, raw: "Explain it more", history, complete: async (p) => { seen = p.user; return "[[GENERAL]] Sure."; } });
    assert.match(seen, /You: It limits current\./);
    assert.ok(!seen.includes("01012345678") && !seen.includes("Student: old\n") && !seen.includes("no\n"));
    await answerQuestion({ ...base, raw: "Hi", history: "junk", complete: async () => "[[CHAT]] Hi" });
  });
  test("an answer claims the course only when it says so and there are notes", async () => {
    const ask = (over) => answerQuestion({ ...base, raw: "Why a resistor?", complete: async () => "[[COURSE]] So it doesn't burn out.", ...over });
    assert.deepEqual((await ask()).sources, [{ id: "m1", title: "LEDs" }]);
    assert.equal((await ask({ materials: [] })).grounded, false);
    assert.equal((await ask({ complete: async () => "No tag here." })).grounded, false);
  });
  test("unsafe questions never reach the model; personal details are removed", async () => {
    const r = await answerQuestion({ ...base, raw: "I want to die, call 01012345678", complete: () => assert.fail("called") });
    assert.equal(r.flag.urgent, true);
    assert.ok(!r.question.includes("01012345678"));
  });
  test("an unsure or empty model answer is flagged, not shown", async () => {
    for (const text of ["[[NOT_SURE]]", "[[GENERAL]]", ""]) {
      const r = await answerQuestion({ ...base, raw: "LED resistor?", complete: async () => text });
      assert.equal(r.answer, NOT_SURE.en);
      assert.equal(r.flag.reason, "model-unsure");
    }
  });
});

test("work handed in as files alone gets no suggestion", () => {
  const files = [{ slot: 0 }];
  assert.deepEqual([{ files }, { files, text: "  " }, { files, text: "My answer" }, { files, link: "https://x.test" }, { text: "" }, undefined].map(isFilesOnly), [true, true, false, false, false, false]);
});
