/**
 * Rule-based achievements. The rules live here in code (explicit and reviewable); the
 * achievements/{id} documents (seeded) only hold display text. Points are server-written only.
 */
const { db, FieldValue } = require("./core");
const config = require("./generated/assistant.config.json");

const BADGES = {
  first_submission: { points: 10, icon: "🚀", title: { en: "First Launch", ar: "أول إطلاق" }, description: { en: "Submitted your first task", ar: "سلّمت أول مهمة" } },
  first_session: { points: 10, icon: "🎬", title: { en: "Lights, Camera", ar: "أول حصة" }, description: { en: "Finished watching your first session", ar: "خلّصت مشاهدة أول حصة" } },
  first_full_score: { points: 20, icon: "⭐", title: { en: "Perfect Score", ar: "الدرجة النهائية" }, description: { en: "Got full marks on a task", ar: "جبت الدرجة النهائية في مهمة" } },
  five_tasks: { points: 30, icon: "🧩", title: { en: "Problem Solver", ar: "حلّال المشاكل" }, description: { en: "5 graded tasks", ar: "5 مهام متصحّحة" } },
  streak_3: { points: 15, icon: "🔥", title: { en: "3-Day Streak", ar: "3 أيام ورا بعض" }, description: { en: "Learned 3 days in a row", ar: "اتعلمت 3 أيام ورا بعض" } },
  streak_7: { points: 40, icon: "⚡", title: { en: "7-Day Streak", ar: "أسبوع كامل" }, description: { en: "Learned 7 days in a row", ar: "اتعلمت 7 أيام ورا بعض" } },
  course_complete: { points: 100, icon: "🏆", title: { en: "Course Champion", ar: "بطل الكورس" }, description: { en: "Finished every session and task in a course", ar: "خلّصت كل الحصص والمهام في كورس" }, perCourse: true },
};

function cairoDay(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(d); // YYYY-MM-DD
}

/** Consecutive-day streak ending today (or yesterday). Pure, unit-tested. */
function streakFrom(days, today = cairoDay()) {
  const set = new Set(days);
  const d = new Date(`${today}T12:00:00Z`);
  if (!set.has(today)) d.setUTCDate(d.getUTCDate() - 1);
  let n = 0;
  while (set.has(d.toISOString().slice(0, 10))) {
    n++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return n;
}

async function award(uid, badgeId, courseId = null) {
  const badge = BADGES[badgeId];
  if (!badge) throw new Error(`unknown badge ${badgeId}`);
  const id = badge.perCourse ? `${uid}_${badgeId}_${courseId}` : `${uid}_${badgeId}`;
  const uaRef = db.doc(`userAchievements/${id}`);
  const statsRef = db.doc(`userStats/${uid}`);
  const userRef = db.doc(`users/${uid}`);

  const awarded = await db.runTransaction(async (tx) => {
    const [ua, user, stats] = await Promise.all([tx.get(uaRef), tx.get(userRef), tx.get(statsRef)]);
    if (ua.exists) return false;
    tx.create(uaRef, { uid, achievementId: badgeId, courseId, points: badge.points, awardedAt: FieldValue.serverTimestamp() });
    tx.set(statsRef, { points: FieldValue.increment(badge.points) }, { merge: true });
    if (user.exists && user.data().leaderboardOptIn === true) {
      const points = (stats.exists ? stats.data().points || 0 : 0) + badge.points;
      tx.set(db.doc(`leaderboard/${uid}`), { nickname: publicName(user.data()), points, updatedAt: FieldValue.serverTimestamp() });
    }
    return true;
  });

  if (awarded) {
    await db.collection("notifications").add({
      uid,
      type: "badge",
      courseId,
      title: { en: `${badge.icon} New badge: ${badge.title.en}`, ar: `${badge.icon} وسام جديد: ${badge.title.ar}` },
      body: { en: `+${badge.points} points from ${config.name.en}`, ar: `+${badge.points} نقطة من ${config.name.ar}` },
      createdAt: FieldValue.serverTimestamp(),
      readAt: null,
    });
  }
  return awarded;
}

/** Leaderboards show a nickname or first name only. */
function publicName(user) {
  return (user.nickname || String(user.name || "").split(/\s+/)[0] || "Student").slice(0, 24);
}

/** Records a day of activity; awards streak badges. Cheap: at most one write per user per 30 min. */
async function touchActivity(uid, courseId) {
  const statsRef = db.doc(`userStats/${uid}`);
  const today = cairoDay();
  const streak = await db.runTransaction(async (tx) => {
    const s = await tx.get(statsRef);
    const d = s.exists ? s.data() : {};
    const last = d.lastActiveAt?.toMillis?.() || 0;
    const days = d.activeDays || [];
    if (Date.now() - last < 30 * 60 * 1000 && days.includes(today)) return null;
    const nextDays = days.includes(today) ? days : [...days, today].slice(-30);
    tx.set(statsRef, { lastActiveAt: FieldValue.serverTimestamp(), activeDays: nextDays }, { merge: true });
    if (courseId) {
      tx.set(db.doc(`courseStudentStats/${uid}_${courseId}`), { uid, courseId, lastActiveAt: FieldValue.serverTimestamp() }, { merge: true });
    }
    return streakFrom(nextDays, today);
  });
  if (streak >= 3) await award(uid, "streak_3");
  if (streak >= 7) await award(uid, "streak_7");
}

async function courseComplete(uid, courseId) {
  const [sessions, tasks, progress, grades] = await Promise.all([
    db.collection("sessions").where("courseId", "==", courseId).get(),
    db.collection("tasks").where("courseId", "==", courseId).get(),
    db.collection("progress").where("uid", "==", uid).where("courseId", "==", courseId).get(),
    db.collection("grades").where("uid", "==", uid).where("courseId", "==", courseId).where("published", "==", true).get(),
  ]);
  const videoIds = sessions.docs.map((s) => s.data().videoId).filter(Boolean);
  if (!videoIds.length && !tasks.size) return false;
  const done = new Set(progress.docs.filter((p) => p.data().completed).map((p) => p.data().videoId));
  const graded = new Set(grades.docs.map((g) => g.data().taskId));
  return videoIds.every((v) => done.has(v)) && tasks.docs.every((t) => graded.has(t.id));
}

async function evaluateAfterGrade(uid, courseId) {
  const grades = await db.collection("grades").where("uid", "==", uid).where("published", "==", true).get();
  if (grades.docs.some((g) => g.data().score >= g.data().maxScore)) await award(uid, "first_full_score");
  if (grades.size >= 5) await award(uid, "five_tasks");
  if (await courseComplete(uid, courseId)) await award(uid, "course_complete", courseId);
}

async function evaluateAfterVideo(uid, courseId) {
  await award(uid, "first_session");
  if (await courseComplete(uid, courseId)) await award(uid, "course_complete", courseId);
}

module.exports = { BADGES, award, touchActivity, evaluateAfterGrade, evaluateAfterVideo, streakFrom, cairoDay, publicName, courseComplete };
