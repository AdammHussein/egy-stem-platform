import { expect, test } from "vitest";
import { docxText, pdfLines } from "./readQuizFile";
import { parseQuiz } from "../../../shared/logic/quizImport.js";
import { cleanComment } from "../../../shared/logic/safety.js";
import { nextDeadline } from "./zaki";

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const p = (text, { list, level = 0, bold } = {}) =>
  `<w:p><w:pPr>${list ? `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${list}"/></w:numPr>` : ""}</w:pPr><w:r><w:rPr>${bold ? "<w:b/>" : ""}</w:rPr><w:t>${text}</w:t></w:r></w:p>`;
const word = (...paragraphs) => `<w:document ${NS}><w:body>${paragraphs.join("")}</w:body></w:document>`;
const numbering = `<w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="lowerLetter"/></w:lvl></w:abstractNum><w:num w:numId="5"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;

test("Word's own numbered lists become questions and options, and the bold option is the right one", () => {
  const xml = word(
    p("Quiz one", { bold: true }),
    p("What blinks?", { list: 5, bold: true }), p("LED", { list: 5, level: 1, bold: true }), p("Wire", { list: 5, level: 1 }),
    p("What spins?", { list: 5 }), p("Resistor", { list: 5, level: 1 }), p("Motor", { list: 5, level: 1, bold: true })
  );
  expect(parseQuiz(docxText(xml, numbering))).toEqual([
    { q: "What blinks?", options: ["LED", "Wire"], answer: 0 },
    { q: "What spins?", options: ["Resistor", "Motor"], answer: 1 },
  ]);
});

test("a typed Word file reads like plain text", () => {
  expect(parseQuiz(docxText(word(p("1) سؤال؟"), p("أ) نعم"), p("ب) لأ"), p("الإجابة: ب"))))).toEqual([{ q: "سؤال؟", options: ["نعم", "لأ"], answer: 1 }]);
});

test("comments stay kind and keep phone numbers out", () => {
  expect(cleanComment("  Great class ").text).toBe("Great class");
  expect(cleanComment("you are stupid").problem).toBe("rude");
  expect(cleanComment("إنت غبي").problem).toBe("rude");
  expect(cleanComment("my number is 01012345678")).toMatchObject({ problem: "", hid: true });
  expect(cleanComment("my number is 01012345678").text).not.toMatch(/\d{5}/);
});

test("the nearest unfinished deadline within a day, once a day", () => {
  const H = 3_600_000;
  const items = [{ id: "a", dueAt: 10 * H }, { id: "b", dueAt: 5 * H }, { id: "c", dueAt: 2 * H, done: true }, { id: "d", dueAt: 40 * H }];
  expect(nextDeadline(items, {}, 0, "today").id).toBe("b");
  expect(nextDeadline(items, { b: "today" }, 0, "today").id).toBe("a");
  expect(nextDeadline(items, { a: "today", b: "today" }, 0, "today")).toBe(null);
});

test("a PDF's Arabic words keep their spaces, and the joined letters come out right", () => {
  const at = (str, x, y, width) => ({ str, transform: [12, 0, 0, 12, x, y], width, height: 12, hasEOL: false });
  const eol = { str: "", transform: [12, 0, 0, 12, 0, 0], width: 0, height: 0, hasEOL: true };
  const items = [at("المقاومة", 60.4, 459, 29.9), at("بتعمل", 35.8, 459, 21.3), at("إيه؟", 18.1, 459, 14.2), eol, at("اإلجابة", 27.2, 387, 25.5), at(":", 23.9, 387, 3.3), at("أ", 18, 387, 2.5)];
  expect(pdfLines(items)).toBe("المقاومة بتعمل إيه؟\nالإجابة: أ");
});
