// What Zaki does when something happens. Pages say what happened — react("submitted") — and never how he looks.
//   rank: a stronger reaction interrupts a weaker one; ms: how long it lasts (0 = until something else happens)
export const REACTIONS = {
  hello: { mood: "hello", rank: 1, ms: 4500 },
  submitted: { mood: "happy", rank: 2, ms: 4500 },
  submittedLate: { mood: "happy", rank: 2, ms: 4500 },
  requested: { mood: "happy", rank: 2, ms: 4500 },
  fix: { mood: "confused", rank: 2, ms: 4000 },
  error: { mood: "sad", rank: 2, ms: 4500 },
  offline: { mood: "sad", rank: 2, ms: 6000 },
  online: { mood: "happy", rank: 1, ms: 3000 },
  sessionDone: { mood: "celebrate", rank: 3, ms: 5000 },
  gradeHigh: { mood: "celebrate", rank: 3, ms: 6500 },
  gradeMid: { mood: "happy", rank: 3, ms: 6500 },
  gradeLow: { mood: "sad", rank: 3, ms: 7000 },
  quizDone: { mood: "celebrate", rank: 3, ms: 5000 },
  deadline: { mood: "shocked", rank: 2, ms: 8000 },
  badge: { mood: "celebrate", rank: 4, ms: 6500 },
};

const bus = new EventTarget();
export const react = (name, vars) => bus.dispatchEvent(new CustomEvent("react", { detail: { name, vars } }));
export function onReact(fn) {
  const listener = (e) => fn(e.detail);
  bus.addEventListener("react", listener);
  return () => bus.removeEventListener("react", listener);
}

// The open course's chat, so clicking Zaki asks about that course. null: no course on this page.
let ask = null;
export const getAsk = () => ask;
export function setAsk(fn) {
  ask = fn;
  bus.dispatchEvent(new Event("ask"));
}
export function onAsk(fn) {
  bus.addEventListener("ask", fn);
  return () => bus.removeEventListener("ask", fn);
}

// His controls live on the student's own page, not beside him. fn opens them; null: he isn't on this page.
let controls = null;
export const getControls = () => controls;
export function setControls(fn) {
  controls = fn;
  bus.dispatchEvent(new Event("controls"));
}
export function onControls(fn) {
  bus.addEventListener("controls", fn);
  return () => bus.removeEventListener("controls", fn);
}

/** Zaki shares the feeling of a grade, and a low one is never the end of the world. */
export function gradeReaction({ score, maxScore }) {
  const share = maxScore > 0 ? score / maxScore : 0;
  return share >= 0.85 ? "gradeHigh" : share >= 0.6 ? "gradeMid" : "gradeLow";
}

/**
 * The nearest thing still to hand in within a day, or null. items: [{ id, title, dueAt, done }]; dueAt in millis.
 * `told`: { id: "2026-12-24" }, the day each was mentioned, so the student hears about it once a day.
 */
export function nextDeadline(items, told, now, day) {
  return items.filter((x) => !x.done && x.dueAt > now && x.dueAt - now <= 24 * 3_600_000 && told[x.id] !== day).sort((a, b) => a.dueAt - b.dueAt)[0] || null;
}

const badgeKey = (b) => (b.courseId ? `${b.id}:${b.courseId}` : b.id);

/**
 * What is new since this student last saw Zaki. `seen` is what was remembered on this device; the first
 * time there is nothing to compare with, so old grades and badges are remembered quietly.
 */
export function whatsNew(seen, { grades, badges }) {
  const next = { ...seen };
  let newGrades = [];
  let newBadges = [];
  if (grades) {
    if (seen.grades) newGrades = grades.filter((g) => seen.grades[g.id] !== g.score);
    next.grades = Object.fromEntries(grades.map((g) => [g.id, g.score]));
  }
  if (badges) {
    // A single badge with no history is a new student's very first one.
    if (seen.badges) newBadges = badges.filter((b) => !seen.badges.includes(badgeKey(b)));
    else if (badges.length === 1) newBadges = badges;
    next.badges = badges.map(badgeKey);
  }
  return { newGrades, newBadges, next };
}

const storeKey = (uid) => `zaki:${uid}`;
export function noteProgress(uid, found) {
  let seen = {};
  try {
    seen = JSON.parse(localStorage.getItem(storeKey(uid))) || {};
  } catch {
    /* private mode or damaged: start over */
  }
  const r = whatsNew(seen, found);
  try {
    localStorage.setItem(storeKey(uid), JSON.stringify(r.next));
  } catch {
    /* private mode */
  }
  return r;
}
