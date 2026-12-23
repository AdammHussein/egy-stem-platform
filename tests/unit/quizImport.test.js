import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { parseQuiz, questionProblem, quizEnds, quizPoints, quizRight, quizState } from "../../shared/logic/quizImport.js";

describe("quiz import", () => {
  test("numbers, letters and an answer line", () => {
    const [a, b] = parseQuiz("Quiz 1 - Arduino\n\n1) Which pin blinks the built-in LED?\nA) 7\nB) 13\nC) A0\nAnswer: B\n\n2. What does LOW mean?\na. 0 volts\nb. 5 volts\nAns: a");
    assert.deepEqual(a, { q: "Which pin blinks the built-in LED?", options: ["7", "13", "A0"], answer: 1 });
    assert.deepEqual(b, { q: "What does LOW mean?", options: ["0 volts", "5 volts"], answer: 0 });
  });
  test("Arabic, with Arabic digits and letters", () => {
    const [a, b] = parseQuiz("س١: أنهي رجل بتنوّر اللمبة؟\nأ) 7\nب) 13\nج) 2\nالإجابة: ب\n\nس2 المقاومة بتعمل إيه؟\nأ- تقلل التيار\nب- تزود التيار\nالإجابة الصحيحة: أ");
    assert.deepEqual(a, { q: "أنهي رجل بتنوّر اللمبة؟", options: ["7", "13", "2"], answer: 1 });
    assert.deepEqual(b, { q: "المقاومة بتعمل إيه؟", options: ["تقلل التيار", "تزود التيار"], answer: 0 });
  });
  test("options on one line, and a star on the right one", () => {
    const [a, b] = parseQuiz("1) Pick one A) red B) green* C) blue\n2) Pick again\nA) x\n*B) y\nC) z");
    assert.deepEqual(a, { q: "Pick one", options: ["red", "green", "blue"], answer: 1 });
    assert.equal(b.answer, 1);
  });
  test("an answer key at the end", () => {
    const list = parseQuiz("1) One\nA) x\nB) y\n2) Two\nA) x\nB) y\n\nAnswers:\n1-B, 2) A");
    assert.deepEqual(list.map((x) => x.answer), [1, 0]);
    assert.equal(parseQuiz("1) One\nأ) س\nب) ص\n\nالإجابات: 1- ب")[0].answer, 1);
  });
  test("true or false", () => {
    assert.deepEqual(parseQuiz("1) A motor is an output (T/F)\nAnswer: True")[0], { q: "A motor is an output", options: ["True", "False"], answer: 0 });
    assert.deepEqual(parseQuiz("1- الحساس بيخرج صوت (صح / خطأ)\nالإجابة: خطأ")[0], { q: "الحساس بيخرج صوت", options: ["صح", "خطأ"], answer: 1 });
  });
  test("bullets from a Word list, several marked options mean nothing", () => {
    assert.deepEqual(parseQuiz("1) Q\n• one\n• two ✓\n• three")[0], { q: "Q", options: ["one", "two", "three"], answer: 1 });
    assert.equal(parseQuiz("1) Q\n• one ✓\n• two ✓")[0].answer, null);
  });
  test("questions without numbers", () => {
    const list = parseQuiz("What is a loop?\nA) repeats\nB) stops\n\nWhat is a pin?\nA) a leg\nB) a wire");
    assert.deepEqual(list.map((x) => x.q), ["What is a loop?", "What is a pin?"]);
  });
  test("a wrapped line joins the question or option before it", () => {
    const [a] = parseQuiz("1) A long question that\ncontinues here\nA) first option\nstill first\nB) second");
    assert.deepEqual([a.q, a.options], ["A long question that continues here", ["first option still first", "second"]]);
  });
  test("decimals and a sentence that begins with Answer are left alone", () => {
    const [a] = parseQuiz("1) Answer the question: how many volts?\nA) 3.3\nB) 1.5");
    assert.deepEqual([a.q, a.options, a.answer], ["Answer the question: how many volts?", ["3.3", "1.5"], null]);
  });
  test("what still needs the instructor", () => {
    assert.equal(questionProblem({ q: "Q", options: ["a", "b"], answer: 1 }), "");
    assert.equal(questionProblem({ q: "Q", options: ["a", "b"], answer: null }), "answer");
    assert.equal(questionProblem({ q: "Q", options: [], answer: null }), "options");
    assert.equal(questionProblem({ q: " ", options: ["a", "b"], answer: 0 }), "text");
    assert.deepEqual(parseQuiz("just a letter to parents"), [{ q: "just a letter to parents", options: [], answer: null }]);
  });
  test("marking and time", () => {
    assert.equal(quizRight({ 0: 1, 1: 0, 3: 2 }, [1, 1, 0, 2]), 2);
    assert.equal(quizPoints(7, 9, 20), 15.5);
    assert.equal(quizPoints(0, 0, 20), 0);
    assert.equal(quizEnds({ startedAt: 1000, durationMin: 1, dueAt: 50_000 }), 50_000);
    assert.equal(quizEnds({ startedAt: 1000, durationMin: null, dueAt: null }), null);
    assert.deepEqual([quizState({ openAt: 5 }, 1), quizState({ dueAt: 5 }, 6), quizState({}, 1)], ["soon", "closed", "open"]);
  });
});
