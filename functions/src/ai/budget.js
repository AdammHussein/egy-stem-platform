// Per-student rate limits and a global monthly cost cap for AI calls.
const config = require("../generated/assistant.config.json");

const limits = config.limits;

function monthKey(d = new Date()) {
  return d.toISOString().slice(0, 7); // "2026-12"
}
function dayKey(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

/** Pure decision used by the transaction below (unit-tested). */
function decideRate(state, now = Date.now()) {
  const minute = Math.floor(now / 60_000);
  const day = dayKey(new Date(now));
  const perMin = state.minute === minute ? state.minuteCount || 0 : 0;
  const perDay = state.day === day ? state.dayCount || 0 : 0;
  if (perMin >= limits.questionsPerMinute) return { ok: false, reason: "minute" };
  if (perDay >= limits.questionsPerDay) return { ok: false, reason: "day" };
  return { ok: true, next: { minute, minuteCount: perMin + 1, day, dayCount: perDay + 1 } };
}

function decideBudget(spentUsd, estimateUsd, budgetUsd = limits.monthlyBudgetUsd) {
  return spentUsd + estimateUsd <= budgetUsd;
}

async function takeRateSlot(db, uid) {
  const ref = db.doc(`rateLimits/ai_${uid}`);
  return db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const r = decideRate(s.exists ? s.data() : {});
    if (r.ok) tx.set(ref, r.next);
    return r;
  });
}

async function budgetAllows(db, estimateUsd) {
  const s = await db.doc(`aiUsage/${monthKey()}`).get();
  return decideBudget(s.exists ? s.data().costUsd || 0 : 0, estimateUsd);
}

async function recordUsage(db, FieldValue, { costUsd, inputTokens, outputTokens, kind }) {
  await db.doc(`aiUsage/${monthKey()}`).set(
    {
      costUsd: FieldValue.increment(costUsd || 0),
      inputTokens: FieldValue.increment(inputTokens || 0),
      outputTokens: FieldValue.increment(outputTokens || 0),
      [`calls.${kind}`]: FieldValue.increment(1),
      budgetUsd: limits.monthlyBudgetUsd,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
}

module.exports = { limits, monthKey, dayKey, decideRate, decideBudget, takeRateSlot, budgetAllows, recordUsage };
