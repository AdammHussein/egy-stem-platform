import { describe, expect, it } from "vitest";
import { MOODS } from "../components/Zaki";
import { strings } from "../i18n/strings";
import { REACTIONS, gradeReaction, whatsNew } from "./zaki";

describe("Zaki", () => {
  it("has a face and a line in both languages for every reaction", () => {
    for (const [name, r] of Object.entries(REACTIONS)) {
      expect(MOODS).toContain(r.mood);
      expect(strings.en[`zaki.${name}`], name).toBeTruthy();
      expect(strings.ar[`zaki.${name}`], name).toBeTruthy();
    }
  });
  it("celebrates high grades and is sad with the student about low ones", () => {
    expect(gradeReaction({ score: 9, maxScore: 10 })).toBe("gradeHigh");
    expect(gradeReaction({ score: 7, maxScore: 10 })).toBe("gradeMid");
    expect(gradeReaction({ score: 3, maxScore: 10 })).toBe("gradeLow");
  });
  it("stays quiet about old grades the first time, then notices new and changed ones", () => {
    const first = whatsNew({}, { grades: [{ id: "a", score: 5 }] });
    expect(first.newGrades).toEqual([]);
    const second = whatsNew(first.next, { grades: [{ id: "a", score: 6 }, { id: "b", score: 9 }] });
    expect(second.newGrades.map((g) => g.id)).toEqual(["a", "b"]);
    expect(whatsNew(second.next, { grades: [{ id: "a", score: 6 }, { id: "b", score: 9 }] }).newGrades).toEqual([]);
  });
  it("celebrates each badge once, including the same badge in another course", () => {
    const first = whatsNew({}, { badges: [{ id: "first_submission" }] });
    expect(first.newBadges).toHaveLength(1);
    const more = whatsNew(first.next, { badges: [{ id: "first_submission" }, { id: "course_complete", courseId: "x" }] });
    expect(more.newBadges).toEqual([{ id: "course_complete", courseId: "x" }]);
    expect(whatsNew(more.next, { badges: [{ id: "course_complete", courseId: "x" }, { id: "course_complete", courseId: "y" }] }).newBadges).toHaveLength(1);
    expect(whatsNew({}, { badges: [{ id: "first_submission" }, { id: "streak_3" }] }).newBadges).toEqual([]);
  });
});
