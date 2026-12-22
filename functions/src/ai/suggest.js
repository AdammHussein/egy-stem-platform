/**
 * AI score/feedback suggestions for submissions.
 * Output goes ONLY to aiSuggestions (status "pending"). This module never writes to /grades.
 * An instructor must approve (and may edit) a suggestion; the instructor's client then writes the grade.
 */
const { db, FieldValue } = require("../core");
const { complete, estimateCost } = require("./provider");
const { budgetAllows, recordUsage } = require("./budget");
const { tokenize } = require("./retrieval");
const { redactPII } = require("./safety");
const { aiProvider } = require("../secrets");

function clampScore(score, maxScore) {
  const n = Number(score);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(maxScore, Math.round(n * 2) / 2));
}

/** Offline heuristic used by the stub provider: rubric keyword coverage. */
function heuristicSuggestion(task, submission) {
  const rubricTerms = [...new Set(tokenize(task.rubric || task.description || ""))];
  const answerTerms = new Set(tokenize(`${submission.text || ""} ${submission.link || ""}`));
  const covered = rubricTerms.filter((t) => answerTerms.has(t));
  const ratio = rubricTerms.length ? covered.length / rubricTerms.length : submission.link ? 0.7 : 0.5;
  const score = clampScore(task.maxScore * Math.min(1, 0.3 + ratio), task.maxScore);
  const missing = rubricTerms.filter((t) => !answerTerms.has(t)).slice(0, 5);
  return {
    score,
    feedback:
      `Auto-check (keyword coverage ${Math.round(ratio * 100)}%).` +
      (missing.length ? ` Possibly missing: ${missing.join(", ")}.` : " Covers the rubric keywords.") +
      (submission.link ? " A link was submitted: open it to check the actual work." : ""),
  };
}

function parseModelJson(text, maxScore) {
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const score = clampScore(j.score, maxScore);
    if (score == null) return null;
    return { score, feedback: String(j.feedback || "").slice(0, 1500) };
  } catch {
    return null;
  }
}

async function createSuggestion({ submissionId, submission, task }) {
  const submittedAtMs = submission.submittedAt?.toMillis?.() || Date.now();
  const id = `${submissionId}_${submittedAtMs}`;
  const ref = db.doc(`aiSuggestions/${id}`);
  if ((await ref.get()).exists) return null;

  let suggestion;
  let provider = aiProvider();
  if (provider === "stub") {
    suggestion = heuristicSuggestion(task, submission);
  } else {
    const work = redactPII(`${submission.text || ""}\n${submission.link ? `Link: ${submission.link}` : ""}`).text;
    const user =
      `TASK: ${task.title}\nMAX SCORE: ${task.maxScore}\nDESCRIPTION:\n${task.description}\n` +
      (task.rubric ? `RUBRIC:\n${task.rubric}\n` : "") +
      `\nSTUDENT SUBMISSION:\n${work}\n\n` +
      `Return ONLY JSON: {"score": number 0-${task.maxScore}, "feedback": "2-4 short, kind, specific sentences for a young student"}`;
    if (!(await budgetAllows(db, estimateCost(user.length + 600, 300)))) return null;
    const res = await complete({
      system:
        "You help an instructor grade student work at EGY STEM. Your output is a SUGGESTION that a human reviews. " +
        "Be fair and encouraging. If the submission is only a link you cannot open, say so in the feedback and score cautiously.",
      user,
      maxTokens: 300,
      task: "grade",
    });
    await recordUsage(db, FieldValue, { ...res, kind: "grade" });
    suggestion = parseModelJson(res.text, task.maxScore) || heuristicSuggestion(task, submission);
  }

  await ref.set({
    submissionId,
    taskId: submission.taskId,
    uid: submission.uid,
    courseId: submission.courseId,
    score: suggestion.score,
    maxScore: task.maxScore,
    feedback: suggestion.feedback,
    provider,
    status: "pending",
    createdAt: FieldValue.serverTimestamp(),
  });
  return id;
}

module.exports = { createSuggestion, heuristicSuggestion, parseModelJson, clampScore };
