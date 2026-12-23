import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { DEFAULT_SCORING, attendanceStatus, courseScore, maxScore, modeOf, scoringOf, taskSlots } from "../../shared/logic/score.js";

const S = scoringOf({});
const H = 3_600_000;
const at = 1_000 * H;
const live = (over) => attendanceStatus({ liveAt: at, durationMin: 90, now: at + 3 * H, ...over });
const eight = Array(8).fill("present");
const slots = { a: 0, b: 1, c: 2, d: 3, e: 4 };
const perfect = Object.keys(slots).map((taskId) => ({ taskId, score: 10, maxScore: 10 }));
const typed = { quizzes: [20, 20, 20], project: 30 };
const score = (over) => courseScore({ scoring: S, statuses: [], grades: [], manual: null, slots, ...over });

describe("attendance", () => {
  test("half the class or more is present, less is partial, none is absent", () => {
    assert.equal(live({ minutes: 45 }), "present");
    assert.equal(live({ minutes: 44 }), "partial");
    assert.equal(live({ minutes: null }), "absent");
    assert.equal(live({ minutes: 0 }), "absent");
  });
  test("nobody is absent before the class ends", () => {
    assert.equal(live({ minutes: null, now: at + H }), "pending");
    assert.equal(live({ minutes: 50, now: at + H }), "present");
  });
  test("the instructor's mark wins", () => {
    assert.equal(live({ minutes: 80, mark: "absent" }), "absent");
    assert.equal(live({ minutes: null, mark: "present" }), "present");
  });
  test("attendance stays open 30 minutes after the planned end, then closes by itself", () => {
    assert.equal(live({ minutes: 20, now: at + 119 * 60_000 }), "pending"); // a 90-minute class: open until minute 120
    assert.equal(live({ minutes: 20, now: at + 121 * 60_000 }), "partial");
  });
  test("a recording counts only when staff say so", () => {
    assert.equal(live({ minutes: null }), "absent");
    assert.equal(live({ minutes: null, mark: "recording" }), "recording");
    assert.equal(attendanceStatus({ liveAt: null }), "pending");
    assert.equal(attendanceStatus({ liveAt: null, mark: "present" }), "present");
  });
});

describe("course score", () => {
  test("the usual split is 250 for everyone", () => assert.equal(maxScore(S), 250));
  test("online students get the whole workshop mark without coming", () => {
    const r = score({ statuses: eight, grades: perfect, manual: typed, mode: "online" });
    assert.deepEqual([r.total, r.max, r.pct, r.parts.workshop.got], [250, 250, 100, 30]);
    assert.equal(score({ mode: "online" }).total, 30); // even before staff type anything
  });
  test("full course students get it by the workshops they came to", () => {
    const s = scoringOf({ scoring: { workshopCount: 3 } });
    const got = (days, scoring = s) => score({ scoring, mode: "full", manual: { workshopDays: days } }).parts.workshop.got;
    assert.deepEqual([got([true, false, true]), got([true, true, true]), got([false, false, false]), got([true], S), got([])], [20, 30, 0, 30, 0]);
    assert.equal(got([true, true, true, true]), 30); // days past the count don't add
    assert.equal(score({ mode: "full", manual: { workshop: 25 } }).parts.workshop.got, 25); // typed before days were counted
  });
  test("nobody gets the workshop mark until their type is chosen", () => {
    assert.equal(score({}).parts.workshop.got, 0);
    assert.equal(modeOf({}, null), null);
    assert.equal(modeOf({}, { inWorkshop: true }), "full");
    assert.equal(modeOf({ mode: "online" }, { inWorkshop: true }), "online");
  });
  test("bonuses go on top", () => {
    const grades = [{ ...perfect[0], bonus: 5 }, ...perfect.slice(1)];
    const r = score({ statuses: eight, grades, mode: "online", manual: { ...typed, projectBonus: 5 } });
    assert.deepEqual([r.total, r.max], [260, 250]);
  });
  test("part of a class, or the recording, is half", () => {
    assert.equal(score({ statuses: ["partial", "recording", "absent", "pending"] }).total, 10);
  });
  test("each task has its own points, and its grade is converted to them", () => {
    const s = scoringOf({ scoring: { tasks: [5, 20, 0] } });
    const r = score({ scoring: s, grades: [{ taskId: "a", score: 4, maxScore: 5 }, { taskId: "b", score: 5, maxScore: 10 }, { taskId: "e", score: 9, maxScore: 10, bonus: 2 }] });
    assert.deepEqual(r.tasks.map((x) => x.got), [4, 10, null]);
    assert.deepEqual([r.parts.tasks.got, r.parts.tasks.max, r.bonus], [14, 25, 2]); // the extra task adds only its bonus
  });
  test("a typed task score wins, even a zero, and stays inside its points", () => {
    const r = score({ grades: perfect, manual: { tasks: [0, null, 99] } });
    assert.deepEqual(r.tasks.map((x) => x.got), [0, 10, 10, 10, 10]);
    assert.equal(r.tasks[0].auto, 10);
  });
  test("tasks take their place, then the rest fill the free ones by due date", () => {
    const tasks = [{ id: "late", dueAt: 9 }, { id: "early", dueAt: 1 }, { id: "second", slot: 2, dueAt: 0 }, { id: "extra", slot: 0, dueAt: 0 }, { id: "over", dueAt: 10 }];
    assert.deepEqual(taskSlots(tasks, 3), { second: 1, early: 0, late: 2 });
  });
  test("a course saved before separate tasks keeps its marks", () => {
    assert.deepEqual(scoringOf({ scoring: { taskCount: 3, taskPoints: 15 } }).tasks, [15, 15, 15]);
    assert.deepEqual(scoringOf({ scoring: { tasks: [] } }).tasks, []);
    assert.equal(scoringOf({ scoring: { tasks: Array(40).fill(1) } }).tasks.length, 15);
  });
  test("a course can change the split, and bad values fall back", () => {
    const s = scoringOf({ scoring: { sessionCount: 4, quizCount: 99, project: "x", recordingPct: 0 } });
    assert.equal(s.sessionCount, 4);
    assert.equal(s.quizCount, 10);
    assert.equal(s.project, DEFAULT_SCORING.project);
    assert.equal(courseScore({ scoring: s, statuses: ["recording"], grades: [], manual: null }).total, 0);
  });
  test("a typed score can't pass its part", () => {
    assert.equal(score({ manual: { quizzes: [500, -4, null], project: 99 } }).total, 50);
  });
});
