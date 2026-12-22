/**
 * Provider-agnostic LLM adapter. Pick with functions/.env:
 *   AI_PROVIDER = stub | gemini | openai | anthropic     (default: stub, free, no network)
 *   AI_MODEL    = model id (optional, defaults below)
 *   AI_BASE_URL = for OpenAI-compatible servers (optional)
 *   AI_PRICE_IN_PER_M / AI_PRICE_OUT_PER_M = USD per 1M tokens, used for the monthly cost cap.
 * The key is the Secret Manager secret AI_API_KEY. It never reaches the browser.
 *
 * complete({ system, user, context, maxTokens, task }) -> { text, inputTokens, outputTokens, costUsd, provider }
 */
const { AI_API_KEY, aiProvider, readSecret } = require("../secrets");

const DEFAULT_MODELS = {
  gemini: "gemini-2.5-flash-lite",
  openai: "gpt-4o-mini",
  anthropic: "claude-haiku-4-5",
};

const priceIn = () => Number(process.env.AI_PRICE_IN_PER_M || 0.5);
const priceOut = () => Number(process.env.AI_PRICE_OUT_PER_M || 2);

function cost(inputTokens, outputTokens) {
  return (inputTokens * priceIn() + outputTokens * priceOut()) / 1_000_000;
}

/** Rough upper-bound estimate (4 chars ~ 1 token) used before calling, for the budget check. */
function estimateCost(chars, maxTokens) {
  return aiProvider() === "stub" ? 0 : cost(Math.ceil(chars / 3), maxTokens);
}

async function postJson(url, headers, body) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`AI provider HTTP ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
  return j;
}

function stub({ context, task, user }) {
  // Deterministic, offline. Lets the whole pipeline (limits, logs, flags, approval queue) be tested for free.
  if (task === "grade") return { text: JSON.stringify({ score: null, feedback: "" }), inputTokens: 0, outputTokens: 0 };
  if (!context?.length) return { text: "[[NOT_SURE]]", inputTokens: 0, outputTokens: 0 };
  const best = context[0];
  const isAr = /[\u0600-\u06FF]/.test(user);
  const snippet = best.text.length > 450 ? `${best.text.slice(0, 450)}…` : best.text;
  const lead = isAr ? `من ملاحظات الكورس (${best.title}):` : `From your course notes (${best.title}):`;
  return { text: `${lead}\n\n${snippet}`, inputTokens: 0, outputTokens: 0 };
}

async function complete({ system, user, context = [], maxTokens = 400, task = "answer" }) {
  const provider = aiProvider();
  if (provider === "stub") return { ...stub({ context, task, user }), costUsd: 0, provider };

  const key = readSecret(AI_API_KEY);
  if (!key) throw new Error("AI_API_KEY secret is not set");
  const model = process.env.AI_MODEL || DEFAULT_MODELS[provider];
  const ctx = context.map((c, i) => `[${i + 1}] ${c.title}\n${c.text}`).join("\n\n---\n\n");
  const userMsg = ctx ? `COURSE MATERIAL:\n${ctx}\n\n===\n\n${user}` : user;

  let text = "";
  let inputTokens = 0;
  let outputTokens = 0;

  if (provider === "gemini") {
    const j = await postJson(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      { "x-goog-api-key": key },
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: userMsg }] }],
        generationConfig: { maxOutputTokens: maxTokens, temperature: 0.2 },
        safetySettings: [
          "HARM_CATEGORY_HARASSMENT",
          "HARM_CATEGORY_HATE_SPEECH",
          "HARM_CATEGORY_SEXUALLY_EXPLICIT",
          "HARM_CATEGORY_DANGEROUS_CONTENT",
        ].map((category) => ({ category, threshold: "BLOCK_LOW_AND_ABOVE" })),
      }
    );
    text = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
    inputTokens = j.usageMetadata?.promptTokenCount || 0;
    outputTokens = j.usageMetadata?.candidatesTokenCount || 0;
  } else if (provider === "openai") {
    const base = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
    const j = await postJson(`${base}/chat/completions`, { Authorization: `Bearer ${key}` }, {
      model,
      max_tokens: maxTokens,
      temperature: 0.2,
      messages: [
        { role: "system", content: system },
        { role: "user", content: userMsg },
      ],
    });
    text = j.choices?.[0]?.message?.content || "";
    inputTokens = j.usage?.prompt_tokens || 0;
    outputTokens = j.usage?.completion_tokens || 0;
  } else if (provider === "anthropic") {
    const j = await postJson(
      "https://api.anthropic.com/v1/messages",
      { "x-api-key": key, "anthropic-version": "2023-06-01" },
      { model, system, max_tokens: maxTokens, temperature: 0.2, messages: [{ role: "user", content: userMsg }] }
    );
    text = (j.content || []).map((p) => p.text || "").join("");
    inputTokens = j.usage?.input_tokens || 0;
    outputTokens = j.usage?.output_tokens || 0;
  } else {
    throw new Error(`Unknown AI_PROVIDER "${provider}"`);
  }

  return { text: text.trim(), inputTokens, outputTokens, costUsd: cost(inputTokens, outputTokens), provider };
}

module.exports = { complete, estimateCost, cost };
