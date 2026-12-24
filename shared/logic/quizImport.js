// Turns the text of a Word file, a PDF or a paste into multiple-choice questions. Pure functions.
// Understands: "1) question" or "س1: سؤال", options "A) ..." or "أ) ..." or bullets (also several on one line),
// the right one marked with * or ✓, an "Answer: B" / "الإجابة: ب" line, or a list of answers at the end.
// The person importing always sees the result and corrects it before saving.

export const MAX_QUESTIONS = 100;
export const MAX_OPTIONS = 8;

const LETTERS = { a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, g: 6, h: 7, أ: 0, ا: 0, إ: 0, ب: 1, ج: 2, د: 3, ه: 4, و: 5 };
const LETTER = "[A-Ha-h]|هـ|[أاإبجده]";
const NUMBERED = /^(?:(?:question|q|السؤال|سؤال|س)\s*(\d{1,3})\s*[).:\-–]*|(\d{1,3})\s*[).:\-–](?!\d))\s*(.*)$/i;
const OPTION = new RegExp(`^[([]?\\s*(${LETTER})\\s*[)\\].:\\-–]\\s*(.+)$`);
const BULLET = /^[•●○▪◦]\s*(.+)$/;
const ANSWER = /^(?:the\s+)?(?:correct\s+answer|right\s+answer|answer|ans|correct|ال[إا]جابة\s+الصحيحة|ال[إا]جابة|الجواب|الحل)\s*(?:is|هي|هو)?\s*[:=\-–]\s*(.+)$/i;
const KEY_TITLE = /^(?:answer\s*key|answers|the\s+answers|key|ال[إا]جابات|نموذج\s+ال[إا]جابة|مفتاح\s+ال[إا]جابة)\s*:?\s*(.*)$/i;
const MARK = /[*✓✔✅]/;
const TRUE = /^(?:true|t|صح|صحيحة|صحيح|صواب)$/i;
const FALSE = /^(?:false|f|خط[أا]|خاطئة|غلط)$/i;
const TF_HINT = /\s*[([]\s*(?:t\s*\/\s*f|true\s*(?:\/|or)\s*false|صح\s*(?:\/|أو|او|أم|ام)\s*(?:خط[أا]|غلط))\s*[)\]]\s*$/i;
const ARABIC = /[\u0600-\u06FF]/;

/** Arabic digits to 1 2 3, the joined letter shapes PDFs keep to plain letters, and no invisible direction marks. */
export function cleanText(text) {
  return String(text || "")
    .replace(/[\uFB50-\uFDFF\uFE70-\uFEFE]/g, (c) => c.normalize("NFKC"))
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u0640]/g, "")
    .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660)
    .replace(/[\u00A0\t]/g, " ")
    .replace(/\r\n?/g, "\n");
}

const letterIndex = (s) => LETTERS[String(s).toLowerCase().replace("هـ", "ه")] ?? null;

/** "Which one? A) x B) y" -> ["Which one?", "A) x", "B) y"], only when the letters run in order. */
function splitOptions(line) {
  const marks = [...line.matchAll(new RegExp(`(?:^|\\s)([*✓✔✅]?\\s*[([]?(${LETTER})[)\\].]\\s*)(?=\\S)`, "g"))];
  const first = marks.findIndex((m) => letterIndex(m[2]) === 0);
  if (first < 0) return [line];
  const run = [marks[first]];
  for (const m of marks.slice(first + 1)) if (letterIndex(m[2]) === run.length) run.push(m);
  if (run.length < 2) return [line];
  const at = run.map((m) => m.index + (/^\s/.test(m[0]) ? 1 : 0));
  return [line.slice(0, at[0]), ...at.map((p, i) => line.slice(p, at[i + 1]))].map((x) => x.trim()).filter(Boolean);
}

/** Takes a "this is the right one" mark off an option. */
function unmark(text) {
  const plain = text.replace(/^\s*[*✓✔✅]\s*/, "").replace(/\s*[*✓✔✅]\s*$/, "").replace(/\s*\((?:correct|الصحيحة|صحيحة|الإجابة الصحيحة)\)\s*$/i, "").trim();
  return { text: plain, right: plain !== text.trim() };
}

/** Which option an answer such as "B", "ب", "true" or the option's own words means. */
function answerIndex(raw, options) {
  const v = unmark(raw).text.replace(/^[([]|[)\].]$/g, "").trim();
  const letter = v.match(new RegExp(`^(${LETTER})(?:\\s*[)\\].:\\-–].*)?$`));
  const same = options.findIndex((o) => o.toLowerCase() === v.toLowerCase());
  if (same >= 0) return same;
  const i = letter ? letterIndex(letter[1]) : null;
  return i !== null && i < options.length ? i : null;
}

/** text -> [{ q, options, answer }]. answer is the right option's index, or null when the file doesn't say. */
export function parseQuiz(text) {
  const lines = cleanText(text).split("\n").map((l) => l.trim());
  const numbered = lines.some((l) => NUMBERED.test(l));
  const found = [];
  const key = {};
  let now = null; // the question being read
  let gap = false; // an empty line came just before
  let inKey = false;
  const start = (n, q) => {
    now = { n: n ?? found.length + 1, q: "", options: [], marked: [], said: null };
    found.push(now);
    if (q) read(q);
  };
  const addOption = (raw) => {
    const o = unmark(raw);
    if (!o.text) return;
    if (o.right) now.marked.push(now.options.length);
    now.options.push(o.text);
  };
  function read(line) {
    for (const part of splitOptions(line)) {
      const bare = part.replace(/^[*✓✔✅]\s*/, "");
      const starred = bare !== part ? "*" : "";
      const option = bare.match(OPTION) || bare.match(BULLET);
      const answer = part.match(ANSWER);
      if (answer && now) now.said = answer[1];
      else if (option && now?.q) addOption(starred + option.at(-1));
      else if (now && !now.options.length) now.q = `${now.q} ${unmark(part).text}`.trim();
      else if (now && !gap) now.options[now.options.length - 1] += ` ${part}`;
    }
  }

  for (const line of lines) {
    if (!line) {
      gap = true;
      continue;
    }
    const title = line.match(KEY_TITLE);
    if (title && found.length && (!title[1] || /^\d/.test(title[1]))) inKey = true;
    if (inKey) {
      for (const m of line.matchAll(new RegExp(`(\\d{1,3})\\s*[).:=\\-–]?\\s*(${LETTER}|true|false|صح|خطأ|غلط)(?=[\\s,،;.)]|$)`, "gi"))) key[Number(m[1])] = m[2];
      continue;
    }
    const n = line.replace(/^[*✓✔✅]\s*/, "").match(NUMBERED);
    if (n) start(Number(n[1] ?? n[2]), n[3]);
    else if (!numbered && !OPTION.test(line.replace(MARK, "").trim()) && !BULLET.test(line) && !ANSWER.test(line) && (!now || (now.options.length > 1 && gap) || now.said)) start(null, line);
    else if (now) read(line);
    gap = false;
  }

  return found.filter((x) => x.q).slice(0, MAX_QUESTIONS).map((x) => {
    const said = x.said ?? key[x.n] ?? null;
    let q = x.q;
    let { options } = x;
    const tf = TF_HINT.test(q) || (said !== null && (TRUE.test(said.trim()) || FALSE.test(said.trim())));
    if (!options.length && tf) {
      q = q.replace(TF_HINT, "");
      options = ARABIC.test(q) ? ["صح", "خطأ"] : ["True", "False"];
    }
    options = options.map((o) => o.slice(0, 300)).slice(0, MAX_OPTIONS);
    let answer = null;
    if (said !== null) {
      const v = said.trim();
      const isTf = options.length === 2 && options.some((o) => TRUE.test(o)) && options.some((o) => FALSE.test(o));
      answer = isTf && (TRUE.test(v) || FALSE.test(v)) ? options.findIndex((o) => (TRUE.test(v) ? TRUE : FALSE).test(o)) : answerIndex(v, options);
    }
    // Word files mark the right option with bold or colour. When every option looks marked, it means nothing.
    if (answer === null && x.marked.length === 1 && x.marked[0] < options.length) [answer] = x.marked;
    return { q: q.slice(0, 1000), options, answer };
  });
}

/** "" when a question is ready, or what is missing: "text", "options" or "answer". */
export function questionProblem({ q, options, answer }) {
  if (!q.trim()) return "text";
  const real = options.filter((o) => o.trim());
  if (real.length < 2 || real.length !== options.length) return "options";
  return Number.isInteger(answer) && answer >= 0 && answer < options.length ? "" : "answer";
}

/** answers: { "0": 2 } by question number. Returns how many are right. */
export const quizRight = (answers, key) => key.reduce((n, right, i) => n + (answers?.[i] === right ? 1 : 0), 0);

/** The quiz's share of its place in the course score, to the nearest quarter. */
export const quizPoints = (right, count, max) => (count ? Math.round((right / count) * max * 4) / 4 : 0);

/** When a started quiz ends, in millis: its own time limit or its closing time, whichever is first. null: no limit. */
export function quizEnds({ startedAt, durationMin, dueAt }) {
  const ends = [durationMin ? startedAt + durationMin * 60_000 : null, dueAt || null].filter(Boolean);
  return ends.length ? Math.min(...ends) : null;
}

/** "soon" | "open" | "closed" */
export function quizState({ openAt, dueAt }, now) {
  if (openAt && now < openAt) return "soon";
  return dueAt && now > dueAt ? "closed" : "open";
}

// "All of the above", "A and B", "كل ما سبق": moving the options would change what these mean.
const POINTS_AT_OTHERS = /\b(?:all|none|both|neither|any) of (?:the )?(?:above|these|them)\b|\b[a-h]\s*(?:and|&|,|or)\s*[a-h]\b|(?:ما|مما|الذي|اللي)\s*سبق|^\s*[أابجده]\s*(?:و|،|,|أو)\s*[أابجده]\s*(?:معا|معاً)?\s*$/i;

function randomFrom(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function mixed(n, random) {
  const list = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * The order one student sees: [{ i, options }], where i is the question's own place and options its options' own places.
 * The same seed always gives the same order. Answers are saved by their own places, so marking doesn't change.
 */
export function quizOrder(items, seed = null) {
  if (seed === null) return items.map((x, i) => ({ i, options: x.options.map((_, k) => k) }));
  const random = randomFrom(seed);
  return mixed(items.length, random).map((i) => {
    const { options } = items[i];
    const fixed = options.some((o) => POINTS_AT_OTHERS.test(o)) || (options.length === 2 && options.every((o) => TRUE.test(o.trim()) || FALSE.test(o.trim())));
    return { i, options: fixed ? options.map((_, k) => k) : mixed(options.length, random) };
  });
}

/** Did this many right answers out of count reach pass percent? The same sum as in firestore.rules. */
export const quizPassed = (right, count, pass) => right * 100 >= pass * count;
