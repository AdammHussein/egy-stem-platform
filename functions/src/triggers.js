// Firestore triggers: keep derived state (submission status, points, badges, leaderboard) server-side.
const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const { logger } = require("firebase-functions");
const { db, FieldValue, REGION } = require("./core");
const { award, touchActivity, evaluateAfterGrade, evaluateAfterVideo, publicName } = require("./achievements");
const { createSuggestion } = require("./ai/suggest");

const opts = (document) => ({ document, region: REGION, retry: false });

exports.onGradeWritten = onDocumentWritten(opts("grades/{gradeId}"), async (event) => {
  const before = event.data.before.exists ? event.data.before.data() : null;
  const after = event.data.after.exists ? event.data.after.data() : null;
  const g = after || before;
  const subRef = db.doc(`submissions/${g.taskId}_${g.uid}`);
  const sub = await subRef.get();

  const nowPublished = after?.published === true;
  const wasPublished = before?.published === true;

  if (sub.exists) {
    const status = nowPublished ? "graded" : "submitted";
    if (sub.data().status !== status) await subRef.update({ status });
  }

  if (nowPublished && !wasPublished) {
    await event.data.after.ref.update({ publishedAt: FieldValue.serverTimestamp() });
    const task = await db.doc(`tasks/${after.taskId}`).get();
    await db.collection("notifications").add({
      uid: after.uid,
      type: "grade",
      courseId: after.courseId,
      taskId: after.taskId,
      title: {
        en: `Your grade is ready: ${task.exists ? task.data().title : "task"}`,
        ar: `درجتك ظهرت: ${task.exists ? task.data().title : "المهمة"}`,
      },
      createdAt: FieldValue.serverTimestamp(),
      readAt: null,
    });
    await evaluateAfterGrade(after.uid, after.courseId);
  }
});

exports.onSubmissionWritten = onDocumentWritten(opts("submissions/{submissionId}"), async (event) => {
  if (!event.data.after.exists) return;
  const before = event.data.before.exists ? event.data.before.data() : null;
  const after = event.data.after.data();
  // Ignore server-side status flips; react only to the student's own (re)submission.
  const resubmitted = !before || before.submittedAt?.toMillis() !== after.submittedAt?.toMillis();
  if (!resubmitted) return;

  await touchActivity(after.uid, after.courseId);
  if (!before) await award(after.uid, "first_submission");

  const task = await db.doc(`tasks/${after.taskId}`).get();
  if (task.exists && task.data().aiSuggest === true) {
    try {
      await createSuggestion({ submissionId: event.params.submissionId, submission: after, task: task.data() });
    } catch (err) {
      logger.error("AI suggestion failed (instructor can still grade manually)", err);
    }
  }
});

exports.onProgressWritten = onDocumentWritten(opts("progress/{progressId}"), async (event) => {
  if (!event.data.after.exists) return;
  const before = event.data.before.exists ? event.data.before.data() : null;
  const after = event.data.after.data();
  await touchActivity(after.uid, after.courseId);
  if (after.completed && !before?.completed) await evaluateAfterVideo(after.uid, after.courseId);
});

// Opt-in leaderboard: a public entry exists only while the student opts in.
exports.onUserWritten = onDocumentWritten(opts("users/{uid}"), async (event) => {
  const uid = event.params.uid;
  const after = event.data.after.exists ? event.data.after.data() : null;
  const ref = db.doc(`leaderboard/${uid}`);
  if (!after || after.leaderboardOptIn !== true) {
    await ref.delete().catch(() => {});
    return;
  }
  const stats = await db.doc(`userStats/${uid}`).get();
  await ref.set({
    nickname: publicName(after),
    points: stats.exists ? stats.data().points || 0 : 0,
    updatedAt: FieldValue.serverTimestamp(),
  });
});
