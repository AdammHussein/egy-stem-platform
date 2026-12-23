// Attendance and the course score. Pure functions, used by every page that shows them.

/** The usual split: 80 + 50 + 30 + 60 + 30 = 250. A course can change any of it (courses/{id}.scoring). */
export const DEFAULT_SCORING = {
  sessionCount: 8, sessionPoints: 10, recordingPct: 50,
  taskCount: 5, taskPoints: 10,
  workshop: 30,
  quizCount: 3, quizPoints: 20,
  project: 30, projectBonus: 5,
};
export const MAX_QUIZZES = 10;

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : fallback);
const round = (n) => Math.round(n * 100) / 100;
const clamp = (n, max) => Math.min(Math.max(num(n), 0), max);

/** A course's split with every value present, whole where it counts things, and never negative. */
export function scoringOf(course) {
  const saved = course?.scoring || {};
  const s = Object.fromEntries(Object.entries(DEFAULT_SCORING).map(([k, d]) => [k, Math.max(0, num(saved[k], d))]));
  s.quizCount = Math.min(MAX_QUIZZES, Math.round(s.quizCount));
  s.sessionCount = Math.round(s.sessionCount);
  s.taskCount = Math.round(s.taskCount);
  s.recordingPct = Math.min(100, s.recordingPct);
  return s;
}

/** The full mark for a course. The workshop counts only for students who take it. */
export function maxScore(s, inWorkshop) {
  return round(s.sessionCount * s.sessionPoints + s.taskCount * s.taskPoints + (inWorkshop ? s.workshop : 0) + s.quizCount * s.quizPoints + s.project);
}

/**
 * present | partial | absent, from the minutes the class page was open or the instructor's own mark.
 * recording = missed the class but watched the whole recording. watched = a session that was never live.
 * pending = not over yet, or nothing to go on.
 */
export function attendanceStatus({ liveAt, durationMin = 120, minutes = null, mark = null, watched = false, now = Date.now() }) {
  if (!liveAt && !mark) return watched ? "watched" : "pending";
  const ended = Boolean(liveAt) && now > liveAt + durationMin * 60_000;
  const auto = minutes !== null && minutes >= durationMin / 2 ? "present" : !ended ? "pending" : minutes ? "partial" : "absent";
  const status = mark || auto;
  return status === "absent" && watched ? "recording" : status;
}

const SHARE = { present: () => 1, watched: () => 1, partial: (s) => s.recordingPct / 100, recording: (s) => s.recordingPct / 100 };
export const sessionPoints = (status, s) => round((SHARE[status]?.(s) || 0) * s.sessionPoints);

/** With more sessions or tasks than the course counts, the student's best ones count. */
const best = (points, count) => [...points].sort((a, b) => b - a).slice(0, count).reduce((n, p) => n + p, 0);

/**
 * grades: published task grades { score, maxScore, bonus }.
 * manual: courseScores record { inWorkshop, workshop, quizzes, project, projectBonus }.
 * Bonuses are added on top, so a total can pass the full mark.
 */
export function courseScore({ scoring: s, statuses, grades, manual }) {
  const inWorkshop = manual?.inWorkshop === true;
  const quizzes = Array.from({ length: s.quizCount }, (_, i) => clamp(manual?.quizzes?.[i], s.quizPoints));
  const parts = {
    sessions: { got: best(statuses.map((x) => sessionPoints(x, s)), s.sessionCount), max: s.sessionCount * s.sessionPoints },
    tasks: { got: best(grades.map((g) => (g.maxScore > 0 ? clamp(g.score / g.maxScore, 1) * s.taskPoints : 0)), s.taskCount), max: s.taskCount * s.taskPoints },
    ...(inWorkshop ? { workshop: { got: clamp(manual.workshop, s.workshop), max: s.workshop } } : {}),
    quizzes: { got: quizzes.reduce((a, b) => a + b, 0), max: s.quizCount * s.quizPoints },
    project: { got: clamp(manual?.project, s.project), max: s.project },
  };
  for (const p of Object.values(parts)) p.got = round(p.got);
  const bonus = round(grades.reduce((n, g) => n + Math.max(0, num(g.bonus)), 0) + clamp(manual?.projectBonus, s.projectBonus));
  const max = maxScore(s, inWorkshop);
  const total = round(Object.values(parts).reduce((n, p) => n + p.got, 0) + bonus);
  return { parts, bonus, total, max, pct: max ? Math.round((total / max) * 100) : 0 };
}
