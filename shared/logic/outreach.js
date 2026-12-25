// Student IDs, templates and reminder texts. Pure, so the same code is tested and used by the pages.

export const CODE = /^[A-Z0-9][A-Z0-9-]{1,23}$/; // firestore.rules use the same pattern
export const validIdStyle = (s) => /^[A-Z0-9-]{1,10}$/.test(s?.keyword || "") && /^\d{1,8}$/.test(s?.start || "");

/**
 * How a course writes its Student IDs: courses/{id}.studentIds = { keyword: "ES", start: "2562", after: true } gives 2562ES, 2563ES...
 * A start of "0001" keeps its zeros. Courses without a keyword share EG26-0001, EG26-0002...
 * counter: where the last number given is kept. Another first number starts another count.
 */
export function idStyle(course, year) {
  const s = course?.studentIds;
  const yy = String(year % 100).padStart(2, "0");
  if (!validIdStyle(s)) return { before: `EG${yy}-`, after: "", start: 1, width: 4, counter: `studentId-${yy}` };
  return { before: s.after ? "" : s.keyword, after: s.after ? s.keyword : "", start: Number(s.start), width: s.start.length, counter: `code-${s.after ? "after" : "before"}-${s.keyword}-${s.start}` };
}
export const studentCode = (style, n) => `${style.before}${String(n).padStart(style.width, "0")}${style.after}`;
/** Is this code already in that style? */
export const inStyle = (style, code) => code.startsWith(style.before) && code.endsWith(style.after) && /^\d+$/.test(code.slice(style.before.length, code.length - style.after.length));

const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Fills {{Name}}-style variables, whatever their case. Returns the text and any variable left without a value. */
export function fill(text, vars, { html = false } = {}) {
  const values = Object.fromEntries(Object.entries(vars).map(([k, v]) => [k.toLowerCase(), v]));
  const missing = new Set();
  const out = String(text).replace(/\{\{\s*([\w-]+)\s*\}\}/g, (all, key) => {
    const v = values[key.toLowerCase()];
    if (v === undefined || v === null || v === "") {
      missing.add(key);
      return all;
    }
    return html ? escapeHtml(v) : String(v);
  });
  return { text: out, missing: [...missing] };
}

/** What one student's record puts into a template. */
export const templateVars = (r, courseTitle = "") => ({ Name: r.nameEn || r.nameAr || r.name, NameAr: r.nameAr || r.name, SCODE: r.code, Course: courseTitle, Email: r.email });

const cairo = (locale, options) => (ms) => new Intl.DateTimeFormat(locale, { timeZone: "Africa/Cairo", ...options }).format(new Date(ms));
const day = { weekday: "long", day: "numeric", month: "long", year: "numeric" };
const moment = { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true };

/** Dates a template can use: a student's first session, and the course's next live class. A date nobody has set stays empty. */
export const dateVars = ({ start, live, now }) => ({
  Start: start ? cairo("en-GB", day)(start) : "",
  StartAr: start ? cairo("ar-EG-u-nu-latn", day)(start) : "",
  Live: live ? cairo("en-GB", moment)(live) : "",
  LiveAr: live ? cairo("ar-EG-u-nu-latn", moment)(live) : "",
  Year: cairo("en-GB", { year: "numeric" })(now),
});

/** A student's final score, only once their instructor has published it. book: one row of lib/gradebook.js. */
export function scoreVars(book) {
  const { total, max, parts } = (book?.manual?.published && book.score) || {};
  const pct = (got, of) => Math.max(1, Math.min(100, Math.round((got / of) * 100) || 0));
  const out = { Score: total === undefined ? "" : String(total), Max: total === undefined ? "" : String(max) };
  // The score ring comes as pictures in steps of 5 (web/public/mail/ring-*.png)
  out.Ring = total === undefined ? "" : String(Math.round(pct(total, max) / 5) * 5);
  for (const [key, name] of PARTS) {
    const p = parts?.[key];
    out[name] = p ? `${p.got}/${p.max}` : "";
    out[`${name}Pct`] = p ? String(pct(p.got, p.max)) : "";
  }
  return out;
}
const PARTS = [["sessions", "Sessions"], ["tasks", "Tasks"], ["quizzes", "Quizzes"], ["workshop", "Workshop"], ["project", "Project"]];

/** Variables nobody can look up, so whoever sends the message types them once for everybody. */
export const TYPED_VARS = ["NewCourse", "StartsOn", "Discount", "Coupon", "Until"];

/** What the certificate says. The name is the student's English one when they gave it. */
export const certificateFacts = (r, course, now) => ({
  name: r.nameEn || r.nameAr || r.name, course: course?.title?.en || course?.title?.ar || "", code: r.code || "",
  date: cairo("en-GB", { day: "numeric", month: "long", year: "numeric" })(now),
});

/** Each course's next live class, never one that has passed: { courseId: ms }. sessions: [{ courseId, liveAt }]. */
export function nextLives(sessions, now) {
  const out = {};
  for (const { courseId, liveAt } of sessions) if (liveAt > now && !(out[courseId] <= liveAt)) out[courseId] = liveAt;
  return out;
}

/** A day typed as "2027-01-09", as a moment that is the same day in Cairo; and back. */
export const fromDay = (v) => (v ? Date.parse(`${v}T10:00:00Z`) : null);
export const toDay = (ms) => (ms ? cairo("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" })(ms) : "");

/** wa.me link with the message already written. */
export function whatsappText(number, text) {
  const n = String(number).replace(/\D/g, "").replace(/^00/, "").replace(/^0/, "20");
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

/** Tasks with nothing handed in: late ones, and those due within `days`. */
export function missingTasks({ tasks, submittedIds, now, days = 7 }) {
  return tasks
    .filter((t) => !submittedIds.includes(t.id) && t.dueAt < now + days * 86400000)
    .sort((a, b) => a.dueAt - b.dueAt)
    .map((t) => ({ ...t, late: t.dueAt < now }));
}

export function reminderText({ name, course, tasks, locale = "ar", url }) {
  const date = (ms) => new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { timeZone: "Africa/Cairo", weekday: "long", day: "numeric", month: "long" }).format(new Date(ms));
  const ar = locale === "ar";
  const lines = tasks.map((t) => `• ${t.title} (${t.late ? (ar ? "كان ميعادها" : "was due") : (ar ? "آخر ميعاد" : "due")} ${date(t.dueAt)})`);
  return ar
    ? [`أهلاً ${name}،`, `معاك فريق EGY STEM. دي المهام اللي لسه مستنيينها في كورس ${course}:`, ...lines, `التسليم من هنا: ${url}`, "لو فيه أي سؤال أو حاجة صعبة، الرد هنا وإحنا معاك."].join("\n")
    : [`Hi ${name},`, `This is the EGY STEM team. These tasks are still open in ${course}:`, ...lines, `Hand them in here: ${url}`, "If you need help with anything, reply here and we'll help."].join("\n");
}

/** An email copied out of Gmail carries Gmail's own picture and link wrappers; this puts the originals back. */
export const cleanEmailHtml = (html) => String(html)
  .replace(/https:\/\/ci\d+\.googleusercontent\.com\/[^"'\s#]*#(https?:\/\/[^"'\s]+)/g, "$1")
  .replace(/\s+data-saferedirecturl="[^"]*"/g, "")
  .replace(/\s+data-saferedirecturl='[^']*'/g, "");

/** The plain-text copy sent with an HTML email. */
export const plainText = (html) => String(html)
  .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "")
  .replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
  .replace(/<br\s*\/?>|<\/(p|div|tr|h\d|li)>/gi, "\n")
  .replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&copy;/g, "©").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
  .replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
