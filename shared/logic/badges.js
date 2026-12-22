// Rule-based badges and points. They are always worked out from a student's own records (submissions,
// published grades, video progress, active days), never stored as a number someone could edit.
export const BADGES = {
  first_submission: { points: 10, title: { en: "First Launch", ar: "أول إطلاق" }, description: { en: "Submitted your first task", ar: "سلّمت أول مهمة" } },
  first_session: { points: 10, title: { en: "Lights, Camera", ar: "أول حصة" }, description: { en: "Finished watching your first session", ar: "خلّصت مشاهدة أول حصة" } },
  first_full_score: { points: 20, title: { en: "Perfect Score", ar: "الدرجة النهائية" }, description: { en: "Got full marks on a task", ar: "جبت الدرجة النهائية في مهمة" } },
  five_tasks: { points: 30, title: { en: "Problem Solver", ar: "حلّال المشاكل" }, description: { en: "5 graded tasks", ar: "5 مهام متصحّحة" } },
  streak_3: { points: 15, title: { en: "3-Day Streak", ar: "3 أيام ورا بعض" }, description: { en: "Learned 3 days in a row", ar: "اتعلمت 3 أيام ورا بعض" } },
  streak_7: { points: 40, title: { en: "7-Day Streak", ar: "أسبوع كامل" }, description: { en: "Learned 7 days in a row", ar: "اتعلمت 7 أيام ورا بعض" } },
  course_complete: { points: 100, title: { en: "Course Champion", ar: "بطل الكورس" }, description: { en: "Finished every session and task in a course", ar: "خلّصت كل الحصص والمهام في كورس" }, perCourse: true },
};

export function cairoDay(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(d); // YYYY-MM-DD
}

/** Longest run of consecutive days in a list of YYYY-MM-DD strings. */
export function bestStreak(days) {
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of [...new Set(days)].sort()) {
    const t = Date.parse(`${d}T12:00:00Z`);
    run = prev !== null && t - prev === 86_400_000 ? run + 1 : 1;
    prev = t;
    best = Math.max(best, run);
  }
  return best;
}

/**
 * Which badges a set of records earns.
 *   submissions [{ taskId }], grades (published) [{ taskId, score, maxScore }], progress [{ videoId, completed }],
 *   days ["YYYY-MM-DD"], courses [{ courseId, videoIds, taskIds }]
 * Returns { earned: [{ id, courseId? }], points }.
 */
export function earnedBadges({ submissions = [], grades = [], progress = [], days = [], courses = [] }) {
  const watched = new Set(progress.filter((p) => p.completed).map((p) => p.videoId));
  const graded = new Set(grades.map((g) => g.taskId));
  const streak = bestStreak(days);
  const earned = [];
  const add = (id, when) => when && earned.push({ id });
  add("first_submission", submissions.length > 0);
  add("first_session", watched.size > 0);
  add("first_full_score", grades.some((g) => g.score >= g.maxScore));
  add("five_tasks", graded.size >= 5);
  add("streak_3", streak >= 3);
  add("streak_7", streak >= 7);
  for (const c of courses) {
    const done = c.videoIds.length + c.taskIds.length > 0
      && c.videoIds.every((v) => watched.has(v)) && c.taskIds.every((t) => graded.has(t));
    if (done) earned.push({ id: "course_complete", courseId: c.courseId });
  }
  return { earned, points: earned.reduce((n, e) => n + BADGES[e.id].points, 0) };
}

/** Leaderboards show a nickname or first name only. */
export function publicName(user) {
  return (user.nickname || String(user.name || "").split(/\s+/)[0] || "Student").slice(0, 24);
}
