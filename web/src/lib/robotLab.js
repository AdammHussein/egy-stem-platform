// The home page's little programming game: a few move commands take the robot to the battery.
// Pressing the same arrow again raises the number in the last line, so right, right, right reads as right(3).
export const COLS = 6;
export const ROWS = 4;
export const MAX_LINES = 8;
export const DIRS = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] };

export const LEVELS = [
  { start: [0, 1], goal: [4, 1], walls: [] },
  { start: [0, 3], goal: [4, 0], walls: [[1, 0], [2, 2], [2, 3], [4, 2]] },
  { start: [0, 0], goal: [5, 3], walls: [[1, 0], [1, 1], [3, 1], [3, 2], [3, 3], [1, 3], [5, 1]] },
];

const same = (a, b) => a[0] === b[0] && a[1] === b[1];
export const isWall = (level, cell) => level.walls.some((w) => same(w, cell));

/** Adds one move. Returns the same program when it is already full. */
export function addMove(program, dir) {
  const last = program[program.length - 1];
  if (last?.dir === dir) return last.n >= 9 ? program : [...program.slice(0, -1), { dir, n: last.n + 1 }];
  return program.length >= MAX_LINES ? program : [...program, { dir, n: 1 }];
}

/** Every step the robot takes: [{ line, at }], and how it ended: "win", "bump" (a chip or the edge) or "short". */
export function runProgram(level, program) {
  const steps = [];
  let at = level.start;
  for (const [line, { dir, n }] of program.entries()) {
    for (let i = 0; i < n; i++) {
      const next = [at[0] + DIRS[dir][0], at[1] + DIRS[dir][1]];
      const off = next[0] < 0 || next[1] < 0 || next[0] >= COLS || next[1] >= ROWS;
      if (off || isWall(level, next)) return { steps: [...steps, { line, at }], end: "bump" };
      at = next;
      steps.push({ line, at });
      if (same(at, level.goal)) return { steps, end: "win" };
    }
  }
  return { steps, end: "short" };
}
