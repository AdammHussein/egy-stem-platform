import { describe, expect, it } from "vitest";
import { addMove, COLS, DIRS, isWall, LEVELS, MAX_LINES, ROWS, runProgram } from "./robotLab";

const write = (...dirs) => dirs.reduce(addMove, []);

describe("robot lab", () => {
  it("joins repeated moves into one line", () => {
    expect(write("right", "right", "up", "right")).toEqual([{ dir: "right", n: 2 }, { dir: "up", n: 1 }, { dir: "right", n: 1 }]);
  });

  it("stops at the line limit", () => {
    const full = Array.from({ length: MAX_LINES }, (_, i) => ({ dir: i % 2 ? "up" : "left", n: 1 }));
    expect(addMove(full, "right")).toBe(full);
  });

  it("wins, bumps and falls short", () => {
    expect(runProgram(LEVELS[0], write("right", "right", "right", "right")).end).toBe("win");
    expect(runProgram(LEVELS[0], write("left")).end).toBe("bump");
    expect(runProgram(LEVELS[0], write("right")).end).toBe("short");
    expect(runProgram(LEVELS[0], []).end).toBe("short");
  });

  it("every level can be solved within the line limit", () => {
    for (const level of LEVELS) {
      expect(isWall(level, level.start) || isWall(level, level.goal)).toBe(false);
      let front = [{ at: level.start, program: [] }];
      const seen = new Set();
      let solved = null;
      while (front.length && !solved) {
        const next = [];
        for (const { at, program } of front) {
          for (const [dir, [dx, dy]] of Object.entries(DIRS)) {
            const to = [at[0] + dx, at[1] + dy];
            if (to[0] < 0 || to[1] < 0 || to[0] >= COLS || to[1] >= ROWS || isWall(level, to) || seen.has(`${to}`)) continue;
            seen.add(`${to}`);
            const p = addMove(program, dir);
            if (`${to}` === `${level.goal}`) solved = p;
            next.push({ at: to, program: p });
          }
        }
        front = next;
      }
      expect(solved).toBeTruthy();
      expect(solved.length).toBeLessThanOrEqual(MAX_LINES);
      expect(runProgram(level, solved).end).toBe("win");
    }
  });
});
