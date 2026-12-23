import assert from "node:assert/strict";
import { test } from "node:test";
import { COMMITTEES, answerErrors, detailErrors, isSchoolEmail, questionsOf, toApplication } from "../../shared/logic/team.js";

const details = { name: "Omar Ali", email: "omar@example.com", whatsapp: "+201000000001", school: "STEM", grade: "11", enrolled: "no", levels: [] };

test("the form is the one EGY STEM wrote: four committees, each with its own pages", () => {
  assert.deepEqual(COMMITTEES.map((c) => [c.id, questionsOf(c.id).length]), [["marketing", 4], ["technical", 6], ["media", 4], ["it", 4]]);
  for (const c of COMMITTEES) {
    assert.equal(c.pages.length, 2); // the page shows four steps for every committee
    assert.equal(new Set(questionsOf(c.id).map((q) => q.key)).size, questionsOf(c.id).length);
    for (const x of [c.name, c.about, ...questionsOf(c.id).map((q) => q.label)]) assert.ok(x.en && x.ar);
  }
});
test("school emails are refused, personal ones are not", () => {
  for (const e of ["a.1@stemx.moe.edu.eg", "a@school.edu", "a@uni.edu.eg "]) assert.ok(isSchoolEmail(e), e);
  for (const e of ["a@example.com", "edu@example.com", "a@education.com", "", undefined]) assert.ok(!isSchoolEmail(e), String(e));
});
test("what is missing is named", () => {
  assert.deepEqual(detailErrors(details), {});
  assert.deepEqual(Object.keys(detailErrors({ ...details, email: "a@x.moe.edu.eg", grade: "", enrolled: "" })), ["email", "grade", "enrolled"]);
  const [, page] = COMMITTEES.find((c) => c.id === "media").pages;
  assert.deepEqual(answerErrors(page, {}), { events: "join.pick" });
  assert.deepEqual(answerErrors(page, { events: "no", sample: "drive" }), { sample: "join.badLink" });
});
test("only the chosen committee's answers are sent", () => {
  const x = toApplication({ ...details, levels: ["1"], committee: "it", answers: { skills: " C++ ", why: "old answer" } });
  assert.deepEqual(x.answers, { skills: "C++", experience: "", languages: "", pressure: "" });
  assert.deepEqual(x.levels, []); // never enrolled
});
