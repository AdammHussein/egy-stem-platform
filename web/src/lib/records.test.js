import { expect, test, vi } from "vitest";
vi.mock("../firebase/config", () => ({ db: {}, auth: {} }));
vi.mock("../firebase/api", () => ({}));
import { finalSheets } from "./records";
import { studentBook } from "./gradebook";
import { splitExtra } from "./extras";
import { scoringOf } from "../../../shared/logic/score.js";

test("the final sheet: details, every mark and the total, one row each, in ID order", () => {
  const course = { scoring: { sessionCount: 2, tasks: [10, 5], quizCount: 1, workshopCount: 3 } };
  const sessions = [{ id: "s1", title: "One" }, { id: "s2", title: "Two" }];
  const common = { course, tasks: [], sessions, attendance: [], progress: [], grades: [], now: 0 };
  const manual = { tasks: [9, null], quizzes: [18], workshopDays: [true, false, true], project: 25, projectBonus: 2 };
  const rows = [
    { uid: "b", name: "Omar", manual: null, ...studentBook({ ...common, enrollment: { mode: "online" }, marks: [], manual: null }) },
    { uid: "a", name: "Mariam", ...studentBook({ ...common, enrollment: { mode: "full" }, manual, marks: [{ sessionId: "s1", status: "present" }, { sessionId: "s2", status: "absent" }] }) },
  ];
  const records = { a: { code: "2562ES", nameEn: "Mariam Ali", whatsapp: "+201000000001", parentPhone: "+201000000002" }, b: { code: "12000ES" } };
  const [sheet, attendance] = finalSheets({ rows, records, scoring: scoringOf(course), sessions, t: (k, v) => (v ? k + v.n : k), locale: "en" });
  const [head, first, second] = sheet.rows;
  expect(first[0]).toBe("2562ES");
  expect(second[0]).toBe("12000ES");
  for (const r of sheet.rows) expect(r).toHaveLength(head.length);
  const cell = (r, start) => r[head.findIndex((h) => h.startsWith(start))];
  expect([cell(first, "att.session1"), cell(first, "att.session2"), cell(first, "final.sessions")]).toEqual([10, 0, 10]);
  expect([cell(first, "score.task1"), cell(first, "score.task2"), cell(first, "score.quiz1")]).toEqual([9, "", 18]);
  expect([1, 2, 3].map((n) => cell(first, "final.workshop" + n))).toEqual([10, 0, 10]);
  expect(cell(first, "score.total")).toBe(10 + 9 + 18 + 20 + 25 + 2);
  expect([1, 2, 3].map((n) => cell(second, "final.workshop" + n))).toEqual([10, 10, 10]); // online: the whole mark
  expect(cell(first, "info.parentPhone")).toBe("+201000000002");
  expect(attendance.rows).toHaveLength(3);
});
test("links to an extra video", () => {
  expect(splitExtra("abc--x2")).toEqual({ sessionId: "abc", extra: 1 });
  expect(splitExtra("abc")).toEqual({ sessionId: "abc", extra: null });
});
