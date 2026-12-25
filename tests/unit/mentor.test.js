// The mentor's assistant: facts from the records, and no names for the AI. Run: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { alerts, byNeed, answerFromRecords, hideNames, named, recordsForAi, showNames, soundOf, taskState } from "../../shared/logic/mentor.js";

const DAY = 86400000;
const now = Date.UTC(2026, 11, 24);
const task = (title, state, dueAt = now - DAY) => ({ id: title, title, state, dueAt, submittedAt: ["toGrade", "draft"].includes(state) ? now - DAY : null });
const list = [
  { name: "Mariam Ahmed Ali", code: "EG26-0001", course: "Arduino", whatsapp: "+201000000001", attendance: { came: 3, missed: 0 }, score: { total: 120, max: 250 }, tasks: [task("Blink", "toGrade"), task("Buzzer", "open", now + DAY)] },
  { name: "Omar Khaled", code: "EG26-0002", course: "Arduino", whatsapp: null, attendance: { came: 1, missed: 2 }, score: { total: 60, max: 250 }, tasks: [task("Blink", "late", now - 3 * DAY)] },
  { name: "Mariam Youssef", code: "", course: "Arduino", whatsapp: null, attendance: { came: 2, missed: 1 }, score: { total: 90, max: 250 }, tasks: [task("Blink", "published")] },
];

test("where a task stands", () => {
  const at = (o) => taskState({ dueAt: now + DAY, now, ...o });
  assert.equal(at({}), "open");
  assert.equal(at({ dueAt: now - 1 }), "late");
  assert.equal(at({ submittedAt: 5 }), "toGrade");
  assert.equal(at({ submittedAt: 5, grade: { published: false, updatedAt: 9 } }), "draft");
  assert.equal(at({ submittedAt: 12, grade: { published: false, updatedAt: 9 } }), "toGrade"); // handed in again
  assert.equal(at({ submittedAt: 5, grade: { published: true, updatedAt: 9 } }), "published");
});
test("alerts: work to correct, late tasks and frequent absence", () => {
  const a = alerts(list);
  assert.deepEqual([a.toGrade.length, a.late.length, a.absent.map((s) => s.name)], [1, 1, ["Omar Khaled"]]);
});
test("students are found by name in either alphabet", () => {
  for (const [en, ar] of [["Mariam", "مريم"], ["Omar", "عمر"], ["Youssef", "يوسف"], ["Ahmed", "أحمد"], ["Khaled", "خالد"], ["Sarah", "سارة"], ["Hassan", "حسن"]]) assert.equal(soundOf(en), soundOf(ar), en);
  assert.deepEqual(named("ايه اخبار عمر؟", list).students.map((s) => s.name), ["Omar Khaled"]);
  assert.equal(named("مريم عاملة ايه", list).students.length, 2);
  assert.deepEqual(named("tell me about Mariam Youssef", list).students.map((s) => s.name), ["Mariam Youssef"]);
  for (const none of ["مين اتأخر مرة تانية؟", "what needs correcting?", "ازاي اشرح المقاومة"]) assert.equal(named(none, list).students.length, 0, none);
});
test("answers come from the records", () => {
  const say = (q, l = "ar") => answerFromRecords(q, list, l);
  for (const q of ["مين لسه مسلمش؟", "مين متأخر في المهام؟", "مين لسه مخلصش التاسك", "Who is late with tasks?"]) { assert.match(say(q), /Omar Khaled: Blink/); assert.doesNotMatch(say(q), /Mariam/); }
  for (const q of ["إيه اللي محتاج تصحيح؟", "مين سلم؟", "What needs correcting?"]) assert.match(say(q), /Mariam Ahmed Ali: Blink/);
  assert.match(say("مين غاب؟"), /Omar Khaled: حضر 1، غاب 2/);
  assert.match(say("رقم مريم احمد"), /\+201000000001/);
  assert.match(say("درجات عمر"), /60 \/ 250/);
  assert.match(say("عمر"), /EG26-0002/);
  assert.match(say("وريني طلابي"), /Mariam Youssef/);
  for (const q of ["اكتب رسالة لعمر عشان متأخر", "How do I explain resistors?", "ازيك"]) assert.equal(say(q), null, q);
  assert.equal(answerFromRecords("مين متأخر؟", [list[2]], "ar"), "مفيش حد متأخر. كل المهام اللي ميعادها جه اتسلّمت.");
});
test("the AI never gets a name, code or number, and the names come back", () => {
  assert.equal(hideNames("اكتب رسالة لعمر", list), "اكتب رسالة ل[S2]");
  assert.equal(hideNames("Write to Omar Khaled about Blink", list), "Write to [S2] about Blink");
  const sent = recordsForAi(list, now).join("\n");
  assert.doesNotMatch(sent, /Mariam|Omar|EG26|\+20/);
  assert.match(sent, /\[S2\].*Blink \(3 days late\)/);
  assert.equal(showNames("Call [S2] and S1. Not [S9].", list), "Call Omar Khaled and Mariam Ahmed Ali. Not [S9].");
});
test("whoever needs the mentor comes first", () => {
  assert.deepEqual([...list].reverse().sort(byNeed).map((s) => s.name), ["Mariam Ahmed Ali", "Omar Khaled", "Mariam Youssef"]);
});
