// The parent's report and the mentors' waiting work. Run: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { parentReport, reportFacts } from "../../shared/logic/parentReport.js";
import { mentorLoads } from "../../shared/logic/mentor.js";

const now = Date.UTC(2026, 11, 25);
const cells = ["present", "partial", "recording", "absent", "pending"].map((status) => ({ status }));
const tasks = [
  { title: "Blink", state: "published", dueAt: now, grade: { score: 8, maxScore: 10 } },
  { title: "Buzzer", state: "draft", dueAt: now, grade: { score: 3, maxScore: 10 } },
  { title: "Servo", state: "late", dueAt: now - 86400000 },
];
const quizzes = [{ title: "Quiz 1", state: "missed" }, { title: "Quiz 2", state: "done", right: 4 }];

test("the report counts only what is published and over", () => {
  const f = reportFacts({ cells, tasks, quizzes, score: { total: 51, max: 250 } });
  assert.deepEqual(f.attendance, { came: 2, recording: 1, missed: 1 });
  assert.deepEqual(f.marks, { count: 1, got: 8, max: 10 }); // the draft's 3 is nobody's business yet
  assert.deepEqual([f.late.map((x) => x.title), f.quizzes], [["Servo"], { done: 1, missed: ["Quiz 1"] }]);
});
test("the report reads well in both languages, with nothing undefined", () => {
  const facts = reportFacts({ cells, tasks, quizzes, score: { total: 51, max: 250 } });
  for (const locale of ["ar", "en"]) {
    const text = parentReport({ name: "Mariam", parent: "Mona", course: "Arduino", facts, locale, now });
    for (const x of ["Mariam", "Mona", "Servo", "Quiz 1", "51", "250"]) assert.ok(text.includes(x), x);
    assert.ok(!/undefined|null|false|NaN|Buzzer/.test(text));
  }
  const empty = parentReport({ name: "Mariam", course: "Arduino", facts: reportFacts({}), now });
  assert.ok(!/undefined|null|false|NaN|الحضور|متأخرة/.test(empty));
});
test("work waits on the student's mentor, the longest wait first", () => {
  const s = (uid, taskId, submittedAt, courseId = "a") => ({ uid, taskId, submittedAt, courseId });
  const loads = mentorLoads({
    courseIds: ["a"], mentoring: [{ id: "u1", mentors: { a: "m1", b: "m9" } }, { id: "u2", mentors: { a: "m2" } }, { id: "u3", mentors: { a: "m3" } }],
    submissions: [s("u1", "t1", 50), s("u1", "t2", 20), s("u2", "t1", 10), s("u3", "t1", 5), s("u4", "t1", 30)],
    drafts: [{ uid: "u3", taskId: "t1", updatedAt: 6 }, { uid: "u2", taskId: "t1", updatedAt: 9 }], // u2 handed in again after the draft
  });
  assert.deepEqual(loads.map((r) => [r.mentor, r.students, r.waiting.map((x) => x.submittedAt)]), [["m2", 1, [10]], ["m1", 1, [20, 50]], ["", 0, [30]], ["m3", 1, []]]);
});
