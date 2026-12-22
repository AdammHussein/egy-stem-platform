/**
 * Student follow-up: per-course stats for the instructor dashboard + nudges from the assistant.
 * One daily scheduled job (Cloud Scheduler gives 3 free jobs per account; this uses 1).
 */
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const { db, FieldValue, Timestamp, REGION, ID_RE, isEnrollmentActive, teachesCourse } = require("./core");
const { cairoDay } = require("./achievements");
const config = require("./generated/assistant.config.json");

const DAY = 86_400_000;

function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / DAY + 1) / 7)).padStart(2, "0")}`;
}

/**
 * Pure: computes one student's follow-up row. Unit-tested.
 * at-risk if any: >=2 late tasks, inactive >=10 days (after enrolling >=7 days ago),
 * or video progress trails the task schedule by > 40 points.
 */
function studentRow({ now, enrolledAt, lastActiveAt, videoIds, progressByVideo, tasks, subsByTask, gradesByTask }) {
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

  const reasons = [];
  if (late.length >= 2) reasons.push("late-tasks");
  if ((inactiveDays == null || inactiveDays >= 10) && enrolledAt && now - enrolledAt >= 7 * DAY) reasons.push("inactive");
  // Only when the course has videos: with none, watchRatio is 0 and everyone would look "behind".
  if (videoIds.length > 0 && expected - watchRatio > 0.4) reasons.push("behind-videos");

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

async function safeCreate(ref, data) {
  try {
    await ref.create(data);
    return true;
  } catch (e) {
    if (e.code === 6 || /already exists/i.test(e.message)) return false;
    throw e;
  }
}

async function computeCourseStats(courseId, { nudge = false, now = Date.now() } = {}) {
  const [course, enrollSnap, sessions, tasksSnap, progress, subs, grades] = await Promise.all([
    db.doc(`courses/${courseId}`).get(),
    db.collection("enrollments").where("courseId", "==", courseId).get(),
    db.collection("sessions").where("courseId", "==", courseId).get(),
    db.collection("tasks").where("courseId", "==", courseId).get(),
    db.collection("progress").where("courseId", "==", courseId).get(),
    db.collection("submissions").where("courseId", "==", courseId).get(),
    db.collection("grades").where("courseId", "==", courseId).where("published", "==", true).get(),
  ]);
  if (!course.exists) return { students: 0 };
  const courseTitle = course.data().title || { en: courseId, ar: courseId };

  const enrollments = enrollSnap.docs.map((d) => d.data()).filter((e) => isEnrollmentActive(e, now));
  const videoIds = sessions.docs.map((s) => s.data().videoId).filter(Boolean);
  const tasks = tasksSnap.docs.map((t) => ({ id: t.id, title: t.data().title, dueAt: t.data().dueAt.toMillis() }));

  const by = (snap, key) => {
    const m = {};
    for (const d of snap.docs) {
      const x = d.data();
      (m[x.uid] ||= {})[x[key]] = x;
    }
    return m;
  };
  const progressBy = by(progress, "videoId");
  const subsBy = by(subs, "taskId");
  const gradesBy = by(grades, "taskId");

  const uids = enrollments.map((e) => e.uid);
  const refs = uids.flatMap((u) => [db.doc(`users/${u}`), db.doc(`userStats/${u}`)]);
  const docs = refs.length ? await db.getAll(...refs) : [];

  const week = isoWeek(new Date(now));
  const isFriday = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Cairo", weekday: "short" }).format(new Date(now)) === "Fri";
  const writer = db.bulkWriter();
  const nudges = [];
  let atRisk = 0;

  enrollments.forEach((e, i) => {
    const user = docs[i * 2].exists ? docs[i * 2].data() : {};
    const stats = docs[i * 2 + 1].exists ? docs[i * 2 + 1].data() : {};
    const row = studentRow({
      now,
      enrolledAt: e.createdAt?.toMillis?.() || null,
      lastActiveAt: stats.lastActiveAt?.toMillis?.() || null,
      videoIds,
      progressByVideo: progressBy[e.uid] || {},
      tasks,
      subsByTask: subsBy[e.uid] || {},
      gradesByTask: gradesBy[e.uid] || {},
    });
    if (row.atRisk) atRisk++;
    writer.set(
      db.doc(`courseStudentStats/${e.uid}_${courseId}`),
      { uid: e.uid, courseId, name: user.name || "", lastActiveAt: stats.lastActiveAt || null, ...row, computedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );

    if (!nudge) return;
    const n = (id, title, body) =>
      nudges.push(safeCreate(db.doc(`notifications/${id}`), {
        uid: e.uid, type: "nudge", courseId, title, body, from: config.id, createdAt: FieldValue.serverTimestamp(), readAt: null,
      }));
    const name = config.name;

    for (const t of tasks) {
      const submitted = (subsBy[e.uid] || {})[t.id];
      if (!submitted && t.dueAt > now && t.dueAt - now < 36 * 3600 * 1000) {
        n(`due_${t.id}_${e.uid}`,
          { en: `⏰ "${t.title}" is due soon`, ar: `⏰ مهمة "${t.title}" ميعادها قرّب` },
          { en: `${name.en}: you can do it! Submit before the deadline.`, ar: `${name.ar}: تقدر تعملها! سلّمها قبل الميعاد.` });
      }
      if (!submitted && t.dueAt <= now && now - t.dueAt < 14 * DAY) {
        n(`late_${t.id}_${e.uid}`,
          { en: `📌 "${t.title}" is late`, ar: `📌 مهمة "${t.title}" متأخرة` },
          { en: `${name.en}: it's not too late to submit. Your instructor will see it.`, ar: `${name.ar}: لسه تقدر تسلّمها، ومدرّسك هيشوفها.` });
      }
    }
    if (row.inactiveDays != null && row.inactiveDays >= 7) {
      n(`inactive_${e.uid}_${courseId}_${week}`,
        { en: `👋 We miss you in ${courseTitle.en}`, ar: `👋 وحشتنا في ${courseTitle.ar}` },
        { en: `${name.en}: one short session today keeps your streak alive!`, ar: `${name.ar}: حصة صغيرة النهارده تكفي ترجّعك للطريق!` });
    }
    if (isFriday) {
      n(`weekly_${e.uid}_${courseId}_${week}`,
        { en: `📊 Your week in ${courseTitle.en}`, ar: `📊 أسبوعك في ${courseTitle.ar}` },
        {
          en: `Videos: ${row.videosCompleted}/${row.videosTotal} · Tasks submitted: ${row.submittedCount}/${row.tasksTotal}` + (row.lateTaskIds.length ? ` · Late: ${row.lateTaskIds.length}` : " · Nothing late, great job!"),
          ar: `الفيديوهات: ${row.videosCompleted}/${row.videosTotal} · المهام المسلّمة: ${row.submittedCount}/${row.tasksTotal}` + (row.lateTaskIds.length ? ` · متأخر: ${row.lateTaskIds.length}` : " · مفيش حاجة متأخرة، برافو!"),
        });
    }
  });

  await writer.close();
  await Promise.allSettled(nudges);
  await db.doc(`courses/${courseId}`).set(
    { stats: { students: enrollments.length, atRisk, computedAt: Timestamp.fromMillis(now) } },
    { merge: true }
  );
  return { students: enrollments.length, atRisk, nudges: nudges.length };
}

exports.dailyFollowUp = onSchedule(
  { schedule: "0 18 * * *", timeZone: "Africa/Cairo", region: REGION, timeoutSeconds: 540, memory: "512MiB" },
  async () => {
    const courses = await db.collection("courses").get();
    for (const c of courses.docs) {
      try {
        const r = await computeCourseStats(c.id, { nudge: true });
        logger.info(`follow-up ${c.id}`, r);
      } catch (err) {
        logger.error(`follow-up failed for ${c.id}`, err);
      }
    }
    // Privacy: keep AI conversation logs for 180 days only.
    const old = await db.collection("aiLogs").where("createdAt", "<", Timestamp.fromMillis(Date.now() - 180 * DAY)).limit(400).get();
    const batch = db.batch();
    old.docs.forEach((d) => batch.delete(d.ref));
    if (!old.empty) await batch.commit();
    logger.info(`deleted ${old.size} old aiLogs; day ${cairoDay()}`);
  }
);

/** Instructor "refresh now" button on the dashboard. */
exports.refreshCourseStats = onCall({ region: REGION, timeoutSeconds: 120 }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "login required");
  const courseId = String(request.data?.courseId || "");
  if (!ID_RE.test(courseId)) throw new HttpsError("invalid-argument", "bad course id");
  const decoded = { uid: request.auth.uid, role: request.auth.token.role || "student" };
  if (!(await teachesCourse(decoded, courseId))) throw new HttpsError("permission-denied", "not your course");
  return computeCourseStats(courseId, { nudge: false });
});

exports._test = { studentRow, isoWeek, computeCourseStats };
