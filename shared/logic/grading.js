// Score suggestions for submissions. A suggestion is only ever a suggestion: an instructor reviews it,
// may edit it, and writes the grade themselves (see firestore.rules).
import { tokenize } from "./retrieval.js";

export function clampScore(score, maxScore) {
  const n = Number(score);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(maxScore, Math.round(n * 2) / 2));
}

/** Work handed in as files alone. The suggestions read only text and links, so here they would wrongly say nothing was handed in. */
export const isFilesOnly = (submission) => Boolean(submission?.files?.length) && !String(submission.text || "").trim() && !String(submission.link || "").trim();

/** Offline heuristic used when the AI service is off: rubric keyword coverage. */
export function heuristicSuggestion(task, submission) {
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

export function parseModelJson(text, maxScore) {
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

