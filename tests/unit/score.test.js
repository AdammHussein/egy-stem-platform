import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { DEFAULT_SCORING, attendanceStatus, courseScore, maxScore, scoringOf } from "../../shared/logic/score.js";

const S = scoringOf({});
const H = 3_600_000;
const at = 1_000 * H;
const live = (over) => attendanceStatus({ liveAt: at, durationMin: 90, now: at + 3 * H, ...over });
const eight = Array(8).fill("present");
const perfect = Array(5).fill({ score: 10, maxScore: 10 });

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
  test("watching the recording helps a student who missed it", () => {
    assert.equal(live({ minutes: null, watched: true }), "recording");
    assert.equal(live({ mark: "absent", watched: true }), "recording");
  });
  test("a session that was never live counts when watched", () => {
    assert.equal(attendanceStatus({ liveAt: null, watched: true }), "watched");
    assert.equal(attendanceStatus({ liveAt: null }), "pending");
  });
});

describe("course score", () => {
  test("the usual split is 250, or 220 without the workshop", () => {
    assert.equal(maxScore(S, true), 250);
    assert.equal(maxScore(S, false), 220);
  });
  test("full marks", () => {
    const r = courseScore({ scoring: S, statuses: eight, grades: perfect, manual: { inWorkshop: true, workshop: 30, quizzes: [20, 20, 20], project: 30 } });
    assert.equal(r.total, 250);
    assert.equal(r.pct, 100);
  });
  test("bonuses go on top", () => {
    const grades = [{ score: 10, maxScore: 10, bonus: 5 }, ...perfect.slice(1)];
    const r = courseScore({ scoring: S, statuses: eight, grades, manual: { inWorkshop: true, workshop: 30, quizzes: [20, 20, 20], project: 30, projectBonus: 5 } });
    assert.equal(r.total, 260);
    assert.equal(r.max, 250);
  });
  test("a student outside the workshop is out of 220 and shows no workshop row", () => {
    const r = courseScore({ scoring: S, statuses: eight, grades: perfect, manual: { inWorkshop: false, workshop: 30, quizzes: [20, 20, 20], project: 30 } });
    assert.equal(r.total, 220);
    assert.equal(r.max, 220);
    assert.equal(r.parts.workshop, undefined);
  });
  test("part of a class, or the recording, is half", () => {
    assert.equal(courseScore({ scoring: S, statuses: ["partial", "recording", "absent", "pending"], grades: [], manual: null }).total, 10);
  });
  test("tasks are scaled to the course's points, and the best ones count", () => {
    const r = courseScore({ scoring: S, statuses: [], grades: [{ score: 4, maxScore: 5 }, ...perfect], manual: null });
    assert.equal(r.parts.tasks.got, 50);
    assert.equal(courseScore({ scoring: S, statuses: [], grades: [{ score: 4, maxScore: 5 }], manual: null }).total, 8);
  });
  test("a course can change the split, and bad values fall back", () => {
    const s = scoringOf({ scoring: { sessionCount: 4, quizCount: 99, project: "x", recordingPct: 0 } });
    assert.equal(s.sessionCount, 4);
    assert.equal(s.quizCount, 10);
    assert.equal(s.project, DEFAULT_SCORING.project);
    assert.equal(courseScore({ scoring: s, statuses: ["recording"], grades: [], manual: null }).total, 0);
  });
  test("a typed score can't pass its part", () => {
    assert.equal(courseScore({ scoring: S, statuses: [], grades: [], manual: { quizzes: [500, -4, null], project: 99 } }).total, 50);
  });
});
