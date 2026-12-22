// Student follow-up, worked out in the instructor's browser from the course's own records.
const DAY = 86_400_000;

/**
 * Pure: computes one student's follow-up row. Unit-tested.
 * at-risk if any: >=2 late tasks or, from a week after enrolling, inactive >=10 days
 * or video progress that trails the task schedule by > 40 points.
 */
export function studentRow({ now, enrolledAt, lastActiveAt, videoIds, progressByVideo, tasks, subsByTask, gradesByTask }) {
  const completed = videoIds.filter((v) => progressByVideo[v]?.completed).length;
  const watchRatio = videoIds.length
    ? videoIds.reduce((s, v) => {
        const p = progressByVideo[v];
        return s + (p ? Math.min(1, p.watchedSeconds / p.duration) : 0);
      }, 0) / videoIds.length
    : 0;
  const duePassed = tasks.filter((t) => t.dueAt <= now);
  const late = duePassed.filter((t) => !subsByTask[t.id]).map((t) => t.id);
  const lateSubmitted = Object.values(subsByTask).filter((s) => s.late).length;
  const pending = tasks.filter((t) => subsByTask[t.id] && !gradesByTask[t.id]).map((t) => t.id);
  const graded = Object.values(gradesByTask);
  const scorePct = graded.length
    ? Math.round((graded.reduce((s, g) => s + g.score, 0) / graded.reduce((s, g) => s + g.maxScore, 0)) * 100)
    : null;
  const expected = tasks.length ? duePassed.length / tasks.length : 0;
  const inactiveDays = lastActiveAt ? Math.floor((now - lastActiveAt) / DAY) : null;

  const settled = enrolledAt && now - enrolledAt >= 7 * DAY;
  const reasons = [];
  if (late.length >= 2) reasons.push("late-tasks");
  if ((inactiveDays == null || inactiveDays >= 10) && settled) reasons.push("inactive");
  // Only when the course has videos: with none, watchRatio is 0 and everyone would look "behind".
  if (settled && videoIds.length > 0 && expected - watchRatio > 0.4) reasons.push("behind-videos");

  return {
    videosCompleted: completed,
    videosTotal: videoIds.length,
    videoProgressPct: Math.round(watchRatio * 100),
    lateTaskIds: late,
    lateSubmittedCount: lateSubmitted,
    pendingTaskIds: pending,
    submittedCount: Object.keys(subsByTask).length,
    tasksTotal: tasks.length,
    scorePct,
    inactiveDays,
    atRisk: reasons.length > 0,
    riskReasons: reasons,
  };
}
