// Attendance and the course score. Pure functions, used by every page that shows them.

/** The usual split: 80 + 50 + 30 + 60 + 30 = 250. A course can change any of it (courses/{id}.scoring). */
export const DEFAULT_SCORING = {
  sessionCount: 8, sessionPoints: 10, recordingPct: 50,
  tasks: [10, 10, 10, 10, 10],
  workshop: 30, workshopCount: 1,
  quizCount: 3, quizPoints: 20,
  project: 30, projectBonus: 5,
};
export const MAX_QUIZZES = 10;
export const MAX_TASKS = 15;
export const MAX_WORKSHOPS = 10;
export const MODES = ["online", "full"];

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : fallback);
const round = (n) => Math.round(n * 100) / 100;
const clamp = (n, max) => Math.min(Math.max(num(n), 0), max);

/** A course's split with every value present, whole where it counts things, and never negative. */
export function scoringOf(course) {
  const saved = course?.scoring || {};
  const { tasks: usual, ...numbers } = DEFAULT_SCORING;
  const s = Object.fromEntries(Object.entries(numbers).map(([k, d]) => [k, Math.max(0, num(saved[k], d))]));
  // Courses saved before each task had its own points: so many tasks, all worth the same.
  const tasks = Array.isArray(saved.tasks) ? saved.tasks : Array(Math.min(MAX_TASKS, Math.round(Math.max(0, num(saved.taskCount, usual.length))))).fill(num(saved.taskPoints, usual[0]));
  s.tasks = tasks.slice(0, MAX_TASKS).map((p) => Math.max(0, num(p)));
  s.workshopCount = Math.min(MAX_WORKSHOPS, Math.max(1, Math.round(s.workshopCount)));
  s.quizCount = Math.min(MAX_QUIZZES, Math.round(s.quizCount));
  s.sessionCount = Math.round(s.sessionCount);
  s.recordingPct = Math.min(100, s.recordingPct);
  return s;
}

const sum = (list) => list.reduce((n, p) => n + p, 0);

/** The full mark for a course, the same for online and full course students. */
export const maxScore = (s) => round(s.sessionCount * s.sessionPoints + sum(s.tasks) + s.workshop + s.quizCount * s.quizPoints + s.project);

/** "online", "full", or null when nobody has chosen yet. Older records only say who takes the workshop. */
export const modeOf = (enrollment, manual) => enrollment?.mode || (manual?.inWorkshop ? "full" : null);

/**
 * Which of the course's tasks (1st, 2nd...) each task on the site is: { taskId: index }.
 * task.slot is 1-based and 0 means it doesn't count. Tasks from before slots fill the free places by due date.
 */
export function taskSlots(tasks, count) {
  const slots = {};
  for (const x of tasks) if (Number.isInteger(x.slot) && x.slot >= 1 && x.slot <= count) slots[x.id] = x.slot - 1;
  const taken = new Set(Object.values(slots));
  const free = Array.from({ length: count }, (_, i) => i).filter((i) => !taken.has(i));
  const due = (x) => x.dueAt?.toMillis?.() ?? num(x.dueAt);
  for (const x of tasks.filter((y) => y.slot === undefined || y.slot === null).sort((a, b) => due(a) - due(b))) {
    if (free.length) slots[x.id] = free.shift();
  }
  return slots;
}

/** Minutes after the planned end while attendance still counts by itself (8 to 10 counts until 10:30). firestore.rules use the same number. */
export const ATTEND_AFTER_MIN = 30;

/**
 * present | partial | absent, from the minutes of the live class only: half the class or more is present.
 * Watching the recording never counts by itself; staff see how much was watched and choose "recording" by hand.
 * pending = attendance is still open, or the session was never live and nobody has marked it.
 */
export function attendanceStatus({ liveAt, durationMin = 120, minutes = null, mark = null, now = Date.now() }) {
  if (mark) return mark;
  if (!liveAt) return "pending";
  if (minutes !== null && minutes >= durationMin / 2) return "present";
  if (now <= liveAt + (durationMin + ATTEND_AFTER_MIN) * 60_000) return "pending";
  return minutes ? "partial" : "absent";
}

const SHARE = { present: () => 1, partial: (s) => s.recordingPct / 100, recording: (s) => s.recordingPct / 100 };
export const sessionPoints = (status, s) => round((SHARE[status]?.(s) || 0) * s.sessionPoints);

/** With more sessions than the course counts, the student's best ones count. */
const best = (points, count) => [...points].sort((a, b) => b - a).slice(0, count).reduce((n, p) => n + p, 0);

/**
 * grades: published task grades { taskId, score, maxScore, bonus }, placed by `slots` (see taskSlots).
 * manual: courseScores record { tasks, workshopDays, quizzes, project, projectBonus }. A typed task score wins over the graded one.
 * mode: online students get the whole workshop mark; full course students get it by the workshops they came to.
 * Bonuses are added on top, so a total can pass the full mark.
 */
export function courseScore({ scoring: s, statuses, grades, manual, mode = null, slots = {} }) {
  const tasks = s.tasks.map((max, i) => {
    const typed = manual?.tasks?.[i];
    const graded = grades.filter((g) => slots[g.taskId] === i && g.maxScore > 0).map((g) => clamp(g.score / g.maxScore, 1) * max);
    const auto = graded.length ? round(Math.max(...graded)) : null;
    return { got: typed === null || typed === undefined ? auto : clamp(typed, max), auto, max };
  });
  const days = (manual?.workshopDays || []).slice(0, s.workshopCount);
  const attended = days.length ? (s.workshop * days.filter(Boolean).length) / s.workshopCount : clamp(manual?.workshop, s.workshop);
  const quizzes = Array.from({ length: s.quizCount }, (_, i) => clamp(manual?.quizzes?.[i], s.quizPoints));
  const parts = {
    sessions: { got: best(statuses.map((x) => sessionPoints(x, s)), s.sessionCount), max: s.sessionCount * s.sessionPoints },
    tasks: { got: sum(tasks.map((x) => x.got || 0)), max: sum(tasks.map((x) => x.max)) },
    workshop: { got: mode === "online" ? s.workshop : mode === "full" ? attended : 0, max: s.workshop },
    quizzes: { got: quizzes.reduce((a, b) => a + b, 0), max: s.quizCount * s.quizPoints },
    project: { got: clamp(manual?.project, s.project), max: s.project },
  };
  for (const p of Object.values(parts)) p.got = round(p.got);
  const bonus = round(grades.reduce((n, g) => n + Math.max(0, num(g.bonus)), 0) + clamp(manual?.projectBonus, s.projectBonus));
  const max = maxScore(s);
  const total = round(Object.values(parts).reduce((n, p) => n + p.got, 0) + bonus);
  return { parts, tasks, mode, bonus, total, max, pct: max ? Math.round((total / max) * 100) : 0 };
}
