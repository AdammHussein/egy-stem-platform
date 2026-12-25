import assert from "node:assert/strict";
import { test } from "node:test";
import { TYPED_VARS, dateVars, fill, fromDay, missingTasks, nextLives, scoreVars, toDay, reminderText, idStyle, inStyle, studentCode, templateVars, whatsappText } from "../../shared/logic/outreach.js";
import { can, fromTime, offDuty, toTime } from "../../shared/logic/staff.js";

test("student codes", () => {
  const usual = idStyle({}, 2026);
  assert.equal(studentCode(usual, 1), "EG26-0001");
  assert.equal(studentCode(idStyle(null, 2027), 12345), "EG27-12345");
  assert.equal(usual.counter, "studentId-26"); // the count that began before courses had keywords goes on
  const mine = idStyle({ studentIds: { keyword: "ES", start: "2562", after: true } }, 2026);
  assert.deepEqual([0, 1].map((i) => studentCode(mine, mine.start + i)), ["2562ES", "2563ES"]);
  const zeros = idStyle({ studentIds: { keyword: "ARD-", start: "001", after: false } }, 2026);
  assert.equal(studentCode(zeros, zeros.start), "ARD-001");
  assert.deepEqual(["2570ES", "ES2570", "EG26-0001", "ES"].map((c) => inStyle(mine, c)), [true, false, false, false]);
  assert.equal(idStyle({ studentIds: { keyword: "", start: "5", after: true } }, 2026).before, "EG26-");
});
test("templates: variables are filled whatever their case, and gaps are reported", () => {
  const vars = templateVars({ name: "Mariam", nameEn: "Mariam Ali", code: "EG26-0001" });
  assert.deepEqual(fill("Hi {{Name}}, {{ scode }}", vars), { text: "Hi Mariam Ali, EG26-0001", missing: [] });
  assert.deepEqual(fill("{{PCODE}} {{Email}}", vars).missing, ["PCODE", "Email"]);
});
test("a name can't put HTML into an email", () => {
  assert.equal(fill("<b>{{Name}}</b>", { Name: "<img src=x>" }, { html: true }).text, "<b>&lt;img src=x&gt;</b>");
});
test("reminders list what is missing, late first", () => {
  const now = Date.UTC(2026, 11, 23);
  const day = 86400000;
  const tasks = [{ id: "a", title: "A", dueAt: now + day }, { id: "b", title: "B", dueAt: now - day }, { id: "c", title: "C", dueAt: now }, { id: "d", title: "D", dueAt: now + 30 * day }];
  const open = missingTasks({ tasks, submittedIds: ["c"], now });
  assert.deepEqual(open.map((t) => [t.id, t.late]), [["b", true], ["a", false]]);
  const text = reminderText({ name: "مريم", course: "أردوينو", tasks: open, url: "https://x" });
  assert.match(text, /مريم/);
  assert.match(text, /كان ميعادها/);
  assert.equal(new URL(whatsappText("010 0123 4567", text)).pathname, "/201001234567");
  assert.equal(new URL(whatsappText("+201001234567", text)).searchParams.get("text"), text);
});
test("switches default to on, and a lock only counts for mentors and instructors", () => {
  assert.equal(can("mentor", undefined, "grades"), true);
  assert.equal(can("mentor", { grades: false }, "grades"), false);
  assert.equal(can("admin", { grades: false }, "grades"), true);
  const hours = { days: [1], from: 0, to: 60, lock: true };
  const wed = Date.UTC(2026, 11, 23, 12);
  assert.equal(offDuty({ role: "instructor", hours }, wed), true);
  assert.equal(offDuty({ role: "admin", hours }, wed), false);
  assert.equal(offDuty({ role: "instructor", hours: { ...hours, lock: false } }, wed), false);
  assert.equal(fromTime(toTime(615)), 615);
});
test("an email pasted from Gmail gets its own pictures and links back", async () => {
  const { cleanEmailHtml, plainText } = await import("../../shared/logic/outreach.js");
  const { EMAILS } = await import("../../web/src/lib/emailTemplates.js");
  const pasted = `<img src="https://ci3.googleusercontent.com/meips/AB_c=s0-d-e1-ft#https://ik.imagekit.io/x/a%20b.png?u=1"><a href="https://wa.me/2" data-saferedirecturl="https://www.google.com/url?q=x&amp;ust=1">Go</a>`;
  assert.equal(cleanEmailHtml(pasted), `<img src="https://ik.imagekit.io/x/a%20b.png?u=1"><a href="https://wa.me/2">Go</a>`);
  const { text, missing } = fill(EMAILS[0].body, { Name: "Mariam", SCODE: "EG26-0001", ...dateVars({ start: Date.UTC(2027, 0, 9, 16), now: Date.UTC(2026, 11, 23) }) }, { html: true });
  assert.deepEqual(missing, []);
  assert.doesNotMatch(text, /PCODE|Platform Code|googleusercontent|saferedirect/);
  assert.match(plainText(text), /EG26-0001/);
  assert.match(plainText(text), /Saturday.? 9 January 2027/);
});
test("ready templates: only known variables, both channels, and an edited copy replaces its original", async () => {
  const { STARTERS, withStarters } = await import("../../web/src/lib/starterTemplates.js");
  const vars = { Name: "M", NameAr: "م", SCODE: "EG26-0001", Course: "C", Email: "e", ...scoreVars({ manual: { published: true }, score: PUBLISHED }), ...Object.fromEntries(TYPED_VARS.map((k) => [k, "x"])), ...dateVars({ start: 1, live: 1, now: 1 }) };
  for (const s of STARTERS) assert.deepEqual([...fill(s.subject, vars).missing, ...fill(s.body, vars).missing], [], s.id);
  assert.ok(STARTERS.filter((s) => s.channel === "whatsapp").length >= 3);
  const all = withStarters([{ id: "wa-live", channel: "whatsapp", name: "Mine", body: "x" }]);
  assert.equal(all.length, STARTERS.length);
  assert.equal(all.find((x) => x.id === "wa-live").name, "Mine");
});
test("dates come from the next live class, never one that has passed", () => {
  const now = Date.UTC(2027, 0, 12);
  const at = (d, h = 16) => Date.UTC(2027, 0, d, h);
  const lives = nextLives([{ courseId: "a", liveAt: at(16) }, { courseId: "a", liveAt: at(9) }, { courseId: "a", liveAt: at(23) }, { courseId: "b", liveAt: 0 }, { courseId: "c", liveAt: at(2) }], now);
  assert.deepEqual(lives, { a: at(16) });
  const v = dateVars({ start: lives.a, live: lives.a, now });
  assert.match(v.StartAr, /16 يناير/);
  assert.match(v.LiveAr, /6:00/); // 16:00 UTC is 6 in the evening in Cairo
  assert.equal(v.Year, "2027");
  assert.equal(dateVars({ now }).Start, "");
  assert.equal(toDay(fromDay("2027-01-09")), "2027-01-09");
});
const part = (got, max) => ({ got, max });
const PUBLISHED = { total: 231, max: 250, parts: { sessions: part(76, 80), tasks: part(46, 50), quizzes: part(53, 60), workshop: part(0, 0), project: part(26, 30) } };
test("every picture and ring an email points to is on the site", async () => {
  const { existsSync } = await import("node:fs");
  const { EMAILS, PICTURES, SITE } = await import("../../web/src/lib/emailTemplates.js");
  const has = (p) => existsSync(new URL(`../../web/public/${p}`, import.meta.url));
  const used = EMAILS.flatMap((e) => [...e.body.matchAll(/(?:src|background)="([^"]+\.png)"/g)].map((m) => m[1])).concat(PICTURES.map((p) => p.src)).filter((u) => u.startsWith(SITE));
  for (const u of new Set(used)) for (const n of u.includes("{{Ring}}") ? Array.from({ length: 21 }, (_, i) => i * 5) : [0]) assert.ok(has(u.slice(SITE.length + 1).replace("{{Ring}}", n)), u);
});
test("a score goes out only once it is published", () => {
  const score = PUBLISHED;
  const v = scoreVars({ score, manual: { published: true } });
  assert.deepEqual([v.Score, v.Max, v.Ring, v.Sessions, v.SessionsPct, v.WorkshopPct], ["231", "250", "90", "76/80", "95", "1"]);
  for (const book of [undefined, { score, manual: null }, { score, manual: { published: false } }]) assert.deepEqual(Object.values(scoreVars(book)).filter(Boolean), []);
});
