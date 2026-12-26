// Staff permissions, work hours, student IDs and messages (emulator). Run: npm run test:rules
import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, test } from "node:test";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { Timestamp, addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, setLogLevel, updateDoc, where, writeBatch } from "firebase/firestore";
import { cairoClock, withinHours } from "../../shared/logic/staff.js";
import { COMMITTEES, questionsOf, toApplication } from "../../shared/logic/team.js";

setLogLevel("silent");
let env;
const ts = serverTimestamp;
before(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
  env = await initializeTestEnvironment({ projectId: "demo-egy-staff", firestore: { rules: readFileSync("firestore.rules", "utf8"), host, port: Number(port) } });
});
after(async () => env?.cleanup());
const put = (path, data) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), path), data));
const as = (uid, claims) => env.authenticatedContext(uid, claims).firestore();
const admin = () => as("admin1", { role: "admin" });

const task = { courseId: "arduino", title: "Blink", description: "", dueAt: Timestamp.fromMillis(Date.now() + 86400000), maxScore: 10, links: [] };
const staff = (role, over = {}) => ({ role, disabled: false, ...over });
const role = (over = {}) => ({ role: "instructor", disabled: false, updatedAt: ts(), updatedBy: "admin1", ...over });
const ALL = [1, 2, 3, 4, 5, 6, 7];

beforeEach(async () => {
  await env.clearFirestore();
  await Promise.all([
    put("courses/arduino", { published: true, instructorIds: ["teach"], title: { en: "Arduino" } }),
    put("courses/other", { published: true, instructorIds: ["teach2"], title: { en: "Other" } }),
    ...["alice", "bob", "teach", "teach2", "ment"].map((u) => put(`users/${u}`, { name: u, ageGroup: "18+" })),
    put("roles/teach", staff("instructor")), put("roles/teach2", staff("instructor")), put("roles/ment", staff("mentor")),
    put("enrollments/alice_arduino", { uid: "alice", courseId: "arduino", active: true, expiresAt: null }),
    put("mentoring/alice", { mentors: { arduino: "ment" }, mentorUids: ["ment"] }),
    put("contacts/alice", { whatsapp: "+201000000001" }), put("contacts/bob", { whatsapp: "+201000000002" }),
    put("phones/alice_arduino", { uid: "alice", courseId: "arduino", whatsapp: "+201000000001" }),
    put("sessions/s1", { courseId: "arduino", title: "S1" }),
    put("tasks/t1", task),
    put("submissions/t1_alice", { uid: "alice", taskId: "t1", courseId: "arduino", text: "x", status: "submitted" }),
    put("grades/t1_alice", { uid: "alice", taskId: "t1", courseId: "arduino", score: 5, published: true }),
    put("attendance/s1_alice", { uid: "alice", sessionId: "s1", courseId: "arduino", minutes: 5 }),
  ]);
});

const writes = {
  content: (db) => addDoc(collection(db, "tasks"), task),
  grades: (db) => setDoc(doc(db, "grades/t1_alice"), { uid: "alice", taskId: "t1", courseId: "arduino", score: 7, maxScore: 10, feedback: "", published: true, gradedBy: "teach", source: "instructor", updatedAt: ts() }),
  attendance: (db) => setDoc(doc(db, "attendanceMarks/s1_alice"), { uid: "alice", sessionId: "s1", courseId: "arduino", status: "present", updatedAt: ts(), updatedBy: "teach" }),
  messages: (db) => addDoc(collection(db, "messages"), { toUid: "alice", fromUid: "teach", courseId: "arduino", body: "Hi", createdAt: ts(), readAt: null }),
};

describe("permission switches", () => {
  for (const off of Object.keys(writes)) {
    test(`an instructor without "${off}" loses that and nothing else`, async () => {
      for (const w of Object.values(writes)) await assertSucceeds(w(as("teach")));
      await put("roles/teach", staff("instructor", { perms: { [off]: false } }));
      for (const [k, w] of Object.entries(writes)) await (k === off ? assertFails : assertSucceeds)(w(as("teach")));
    });
  }
  test("a course's links need content, and only an admin sets how its student IDs look", async () => {
    const edit = (by, d) => updateDoc(doc(by, "courses/arduino"), d);
    const links = [{ title: "Tinkercad", url: "https://www.tinkercad.com/", note: "" }];
    await assertSucceeds(edit(as("teach"), { links }));
    await assertFails(edit(as("alice"), { links }));
    await assertFails(edit(as("ment"), { links }));
    await assertFails(edit(as("teach"), { links: Array(21).fill(links[0]) }));
    const ids = { keyword: "ES", start: "2562", after: true };
    await assertSucceeds(edit(admin(), { studentIds: ids }));
    await assertFails(edit(as("teach"), { studentIds: { ...ids, keyword: "XX" } }));
    for (const bad of [{ keyword: "es" }, { start: "x" }, { after: "yes" }, { keyword: "" }]) await assertFails(edit(admin(), { studentIds: { ...ids, ...bad } }));
    await assertSucceeds(edit(admin(), { studentIds: null }));
    await put("roles/teach", staff("instructor", { perms: { content: false } }));
    await assertFails(edit(as("teach"), { links: [] }));
  });
  test("a mentor corrects attendance, quizzes and scores of their own students, and never publishes", async () => {
    await put("enrollments/bob_arduino", { uid: "bob", courseId: "arduino", active: true, expiresAt: null });
    const attend = (uid, by = "ment") => setDoc(doc(as(by), `attendanceMarks/s1_${uid}`), { uid, sessionId: "s1", courseId: "arduino", status: "present", updatedAt: ts(), updatedBy: by });
    const score = (uid, o = {}, by = "ment") => setDoc(doc(as(by), `courseScores/arduino_${uid}`), { uid, courseId: "arduino", inWorkshop: false, workshop: null, workshopDays: [], tasks: [], quizzes: [15], project: null, projectBonus: null, published: false, updatedAt: ts(), updatedBy: by, ...o });
    await assertSucceeds(attend("alice"));
    await assertFails(attend("bob"));
    await assertFails(attend("alice", "alice"));
    await assertSucceeds(deleteDoc(doc(as("ment"), "attendanceMarks/s1_alice")));
    await assertSucceeds(score("alice"));
    await assertSucceeds(getDocs(query(collection(as("ment"), "courseScores"), where("courseId", "==", "arduino"), where("uid", "==", "alice"))));
    await assertFails(getDoc(doc(as("alice"), "courseScores/arduino_alice"))); // a draft
    await assertFails(score("bob"));
    await assertFails(score("alice", { published: true }));
    await assertFails(score("alice", { published: false }, "alice"));
    await assertSucceeds(score("alice", { published: true }, "teach"));
    await assertFails(score("alice")); // published: the instructor's from now on
    await put("quizAttempts/q1_alice", { uid: "alice", quizId: "q1", courseId: "arduino", answers: {}, submittedAt: null });
    await put("quizAttempts/q1_bob", { uid: "bob", quizId: "q1", courseId: "arduino", answers: {}, submittedAt: null });
    await assertFails(deleteDoc(doc(as("ment"), "quizAttempts/q1_bob")));
    await assertSucceeds(deleteDoc(doc(as("ment"), "quizAttempts/q1_alice")));
    await put("courseScores/arduino_alice", { uid: "alice", courseId: "arduino", published: false });
    await put("roles/ment", staff("mentor", { perms: { correct: false } }));
    await assertFails(attend("alice"));
    await assertFails(score("alice"));
    await put("roles/ment", staff("mentor", { perms: { attendance: false } }));
    await assertFails(attend("alice"));
  });
  test("extra videos open like the lecture's own link", async () => {
    await put("enrollments/alice_arduino", { uid: "alice", courseId: "arduino", active: true, expiresAt: null });
    const save = (by, o = {}) => setDoc(doc(as(by), "sessionExtras/s1"), { courseId: "arduino", items: [{ title: "Wiring", youtubeId: "abcdefghijk" }], ...o });
    await assertSucceeds(save("teach"));
    for (const u of ["alice", "ment", "teach2"]) await assertFails(save(u));
    for (const bad of [{ items: [{ title: "x", youtubeId: "short" }] }, { items: [{ title: "", youtubeId: "abcdefghijk" }] }, { items: Array(6).fill({ title: "x", youtubeId: "abcdefghijk" }) }, { url: "x" }]) await assertFails(save("teach", bad));
    await assertSucceeds(getDoc(doc(as("alice"), "sessionExtras/s1")));
    await assertFails(getDoc(doc(as("bob"), "sessionExtras/s1")));
    await put("sessions/s1", { courseId: "arduino", title: "S", needsQuiz: "q9" });
    await assertFails(getDoc(doc(as("alice"), "sessionExtras/s1"))); // waits for a quiz
  });
  test("course details need content, scoring needs grades", async () => {
    await put("roles/teach", staff("instructor", { perms: { content: false } }));
    await assertFails(updateDoc(doc(as("teach"), "courses/arduino"), { title: { en: "x" } }));
    await assertSucceeds(updateDoc(doc(as("teach"), "courses/arduino"), { scoring: { quizCount: 3 } }));
    await put("roles/teach", staff("instructor", { perms: { grades: false } }));
    await assertFails(updateDoc(doc(as("teach"), "courses/arduino"), { scoring: { quizCount: 4 } }));
  });
  test("a mentor sees only what is switched on, for their own students", async () => {
    const see = { grades: "grades/t1_alice", attendance: "attendance/s1_alice", messages: "contacts/alice" };
    for (const p of Object.values(see)) await assertSucceeds(getDoc(doc(as("ment"), p)));
    for (const off of Object.keys(see)) {
      await put("roles/ment", staff("mentor", { perms: { [off]: false } }));
      for (const [k, p] of Object.entries(see)) await (k === off ? assertFails : assertSucceeds)(getDoc(doc(as("ment"), p)));
    }
    await assertFails(getDoc(doc(as("ment"), "contacts/bob")));
  });
  test("a mentor can work out missing tasks, but never change one", async () => {
    const db = as("ment");
    await assertSucceeds(getDocs(query(collection(db, "tasks"), where("courseId", "==", "arduino"))));
    await assertSucceeds(getDocs(query(collection(db, "submissions"), where("courseId", "==", "arduino"), where("uid", "==", "alice"))));
    await assertFails(getDocs(query(collection(db, "submissions"), where("courseId", "==", "arduino"), where("uid", "==", "bob"))));
    await assertFails(updateDoc(doc(db, "tasks/t1"), { title: "x" }));
  });
  test("a mentor corrects their own students' work as a draft, and never publishes", async () => {
    const save = (uid, over = {}, by = "ment") => setDoc(doc(as(by), `grades/t1_${uid}`), { uid, taskId: "t1", courseId: "arduino", score: 7, maxScore: 10, feedback: "Good", published: false, gradedBy: by, source: "mentor", updatedAt: ts(), ...over });
    await assertFails(save("alice")); // already published by the instructor
    await put("grades/t1_alice", { uid: "alice", taskId: "t1", courseId: "arduino", score: 5, published: false });
    await assertSucceeds(save("alice"));
    await assertSucceeds(getDocs(query(collection(as("ment"), "grades"), where("courseId", "==", "arduino"), where("uid", "==", "alice"), where("published", "==", false))));
    await assertFails(getDoc(doc(as("alice"), "grades/t1_alice")));
    for (const bad of [{ published: true }, { source: "instructor" }, { score: 11 }]) await assertFails(save("alice", bad));
    await assertFails(updateDoc(doc(as("ment"), "submissions/t1_alice"), { status: "graded" }));
    await put("enrollments/bob_arduino", { uid: "bob", courseId: "arduino", active: true, expiresAt: null });
    await put("submissions/t1_bob", { uid: "bob", taskId: "t1", courseId: "arduino", text: "x", status: "submitted" });
    await assertFails(save("bob")); // not their student
    await put("roles/ment", staff("mentor", { perms: { correct: false } }));
    await assertFails(save("alice"));
    await assertFails(getDoc(doc(as("ment"), "grades/t1_alice")));
  });
  test("a mentor sees who took a quiz, for their own students, and the answer key only to correct", async () => {
    await put("quizzes/q1", { courseId: "arduino", title: "Q", published: true, count: 1 });
    await put("quizKeys/q1", { courseId: "arduino", answers: [1] });
    for (const u of ["alice", "bob"]) await put(`quizAttempts/q1_${u}`, { uid: u, quizId: "q1", courseId: "arduino", answers: { 0: 1 }, submittedAt: null });
    const tries = (u) => getDocs(query(collection(as("ment"), "quizAttempts"), where("courseId", "==", "arduino"), where("uid", "==", u)));
    await assertSucceeds(getDocs(query(collection(as("ment"), "quizzes"), where("courseId", "==", "arduino"), where("published", "==", true))));
    await assertSucceeds(tries("alice"));
    await assertFails(tries("bob"));
    await assertSucceeds(getDoc(doc(as("ment"), "quizKeys/q1")));
    await assertFails(getDoc(doc(as("alice"), "quizKeys/q1")));
    await put("roles/ment", staff("mentor", { perms: { correct: false } }));
    await assertFails(getDoc(doc(as("ment"), "quizKeys/q1")));
    await put("roles/ment", staff("mentor", { perms: { grades: false } }));
    await assertFails(tries("alice"));
  });
  test("follow-up notes: written by the student's mentor and staff, never seen by the student or changed", async () => {
    const note = (by, o = {}) => ({ uid: "alice", courseId: "arduino", kind: "parentCall", day: "2026-12-20", text: "Called the mother", by, name: by, createdAt: serverTimestamp(), ...o });
    const add = (u, id, o) => setDoc(doc(as(u), `followUps/${id}`), note(u, o));
    await put("enrollments/bob_arduino", { uid: "bob", courseId: "arduino", active: true, expiresAt: null });
    await assertSucceeds(add("ment", "n1"));
    await assertSucceeds(add("teach", "n2"));
    for (const [u, o] of [["ment", { uid: "bob" }], ["ment", { by: "teach" }], ["ment", { name: "teach" }], ["ment", { text: "" }], ["ment", { day: "yesterday" }], ["alice", {}], ["teach2", {}]]) await assertFails(add(u, "bad", o));
    const theirs = (u, uid) => getDocs(query(collection(as(u), "followUps"), where("courseId", "==", "arduino"), where("uid", "==", uid)));
    await assertSucceeds(theirs("ment", "alice"));
    await assertSucceeds(theirs("teach", "alice"));
    for (const [u, uid] of [["alice", "alice"], ["ment", "bob"], ["teach2", "alice"]]) await assertFails(theirs(u, uid));
    await assertFails(updateDoc(doc(as("ment"), "followUps/n1"), { text: "Something else" }));
    await assertFails(deleteDoc(doc(as("ment"), "followUps/n2")));
    await assertSucceeds(deleteDoc(doc(as("ment"), "followUps/n1")));
  });
  test("a mentor can't score work that was never handed in", async () => {
    await put("tasks/t2", task);
    await assertFails(setDoc(doc(as("ment"), "grades/t2_alice"), { uid: "alice", taskId: "t2", courseId: "arduino", score: 7, maxScore: 10, feedback: "", published: false, gradedBy: "ment", source: "mentor", updatedAt: ts() }));
  });
  test("nobody gives themselves a permission, and only known ones are accepted", async () => {
    await assertFails(updateDoc(doc(as("teach"), "roles/teach"), { perms: {} }));
    await assertSucceeds(setDoc(doc(admin(), "roles/teach"), role({ perms: { grades: false }, phone: "01000000009" })));
    await assertFails(setDoc(doc(admin(), "roles/teach"), role({ perms: { everything: true } })));
    await assertFails(setDoc(doc(admin(), "roles/teach"), role({ perms: { grades: "no" } })));
  });
});

describe("work hours", () => {
  // A window around now, and one that has nothing to do with now, on the Cairo clock.
  const c = cairoClock(Date.now());
  const at = (m) => ((m % 1440) + 1440) % 1440;
  const open = { days: ALL, from: at(c.minutes - 60), to: at(c.minutes + 60), lock: true };
  const closed = { days: ALL, from: at(c.minutes + 120), to: at(c.minutes + 240), lock: true };
  const works = () => writes.grades(as("teach"));
  test("the lock shuts staff powers outside the hours, and only then", async () => {
    await put("roles/teach", staff("instructor", { hours: open }));
    await assertSucceeds(works());
    await put("roles/teach", staff("instructor", { hours: closed }));
    await assertFails(works());
    await assertFails(getDoc(doc(as("teach"), "grades/t1_alice")));
    await assertSucceeds(getDoc(doc(as("teach"), "roles/teach"))); // so the site can say why
    await put("roles/teach", staff("instructor", { hours: { ...closed, lock: false } }));
    await assertSucceeds(works());
  });
  test("another weekday is outside the hours", async () => {
    const day = { days: [c.day], from: 0, to: 1440, lock: true };
    await put("roles/teach", staff("instructor", { hours: day }));
    await assertSucceeds(works());
    await put("roles/teach", staff("instructor", { hours: { ...day, days: ALL.filter((d) => d !== c.day) } }));
    await assertFails(works());
  });
  test("a mentor is locked the same way", async () => {
    await put("roles/ment", staff("mentor", { hours: closed }));
    await assertFails(getDoc(doc(as("ment"), "contacts/alice")));
  });
  test("bad hours are refused", async () => {
    const save = (hours) => setDoc(doc(admin(), "roles/teach"), role({ hours }));
    await assertSucceeds(save({ days: [7, 1], from: 600, to: 1080, lock: true }));
    await assertSucceeds(save(null));
    for (const bad of [{ days: [], from: 0, to: 60, lock: true }, { days: [8], from: 0, to: 60, lock: true }, { days: [1], from: 60, to: 60, lock: true }, { days: [1], from: 0, to: 60 }]) await assertFails(save(bad));
  });
  test("the site and the rules agree on overnight hours", () => {
    const night = { days: [4], from: 1320, to: 120 }; // Thursday 22:00 to 02:00
    assertEqual(withinHours(night, Date.UTC(2026, 11, 24, 21)), true); // Thu 23:00 in winter
    assertEqual(withinHours(night, Date.UTC(2026, 11, 24, 23)), true); // Fri 01:00
    assertEqual(withinHours(night, Date.UTC(2026, 11, 25, 21)), false); // Fri 23:00
    assertEqual(withinHours(night, Date.UTC(2026, 6, 2, 19)), true); // Thu 22:00 in summer
  });
});
function assertEqual(a, b) { if (a !== b) throw new Error(`${a} !== ${b}`); }

describe("student IDs and phone numbers", () => {
  test("only an admin gives an ID, and may change it", async () => {
    const id = { code: "EG26-0001", createdAt: ts() };
    await assertFails(setDoc(doc(as("alice"), "studentIds/alice"), id));
    await assertFails(setDoc(doc(as("teach"), "studentIds/alice"), id));
    await assertFails(setDoc(doc(admin(), "studentIds/alice"), { ...id, code: "hello" }));
    await assertSucceeds(setDoc(doc(admin(), "studentIds/alice"), id));
    await assertSucceeds(setDoc(doc(admin(), "studentIds/alice"), { ...id, code: "2562ES" }));
    for (const u of ["alice", "teach", "ment"]) await assertFails(setDoc(doc(as(u), "studentIds/alice"), { ...id, code: "2563ES" }));
    await assertSucceeds(getDoc(doc(as("alice"), "studentIds/alice")));
    await assertFails(getDoc(doc(as("bob"), "studentIds/alice")));
  });
  test("the counter only goes up", async () => {
    await assertSucceeds(setDoc(doc(admin(), "counters/studentId-26"), { last: 5 }));
    await assertFails(setDoc(doc(admin(), "counters/studentId-26"), { last: 4 }));
    await assertFails(setDoc(doc(as("teach"), "counters/studentId-26"), { last: 9 }));
  });
  test("an instructor reads numbers in their own course only", async () => {
    const list = (u) => getDocs(query(collection(as(u), "phones"), where("courseId", "==", "arduino")));
    await assertSucceeds(list("teach"));
    await assertFails(list("teach2"));
    await assertFails(list("bob"));
    await assertFails(getDoc(doc(as("teach"), "contacts/alice")));
    await assertFails(getDoc(doc(as("teach"), "studentInfo/alice")));
  });
  test("a student updates their number everywhere at once, and only their own", async () => {
    const save = (u, copy) => {
      const db = as(u);
      const b = writeBatch(db);
      b.set(doc(db, `contacts/${u}`), { whatsapp: "+201111111111", updatedAt: ts() });
      b.set(doc(db, `phones/${u}_arduino`), { uid: u, courseId: "arduino", whatsapp: copy });
      return b.commit();
    };
    await assertSucceeds(save("alice", "+201111111111"));
    await assertFails(save("alice", "01222222222"));
    await assertFails(save("bob", "+201111111111")); // not enrolled
  });
});

describe("messages out", () => {
  const url = "https://script.google.com/macros/s/AKfy_c-1/exec";
  test("templates and the mailbox belong to admins", async () => {
    const t = { name: "Welcome", channel: "email", subject: "Hi", body: "<p>Hi</p>", updatedAt: ts() };
    await assertSucceeds(setDoc(doc(admin(), "templates/w"), t));
    await assertSucceeds(setDoc(doc(admin(), "mailSettings/main"), { url }));
    await assertFails(setDoc(doc(admin(), "mailSettings/main"), { url: "https://example.com/steal" }));
    for (const u of ["alice", "teach", "ment"]) {
      await assertFails(getDoc(doc(as(u), "templates/w")));
      await assertFails(getDoc(doc(as(u), "mailSettings/main")));
      await assertFails(setDoc(doc(as(u), "templates/w"), t));
    }
  });
  test("anyone may read where the password email is asked for, and only admins set it, to a Google script", async () => {
    const at = (db) => doc(db, "publicSettings/passwordMail");
    await assertSucceeds(setDoc(at(admin()), { url }));
    await assertSucceeds(getDoc(at(env.unauthenticatedContext().firestore())));
    for (const u of ["alice", "teach", "ment"]) await assertFails(setDoc(at(as(u)), { url }));
    await assertFails(setDoc(at(admin()), { url: "https://example.com/steal" }));
    await assertFails(setDoc(doc(admin(), "publicSettings/other"), { url }));
    await assertFails(getDoc(doc(as("alice"), "publicSettings/other")));
  });
  test("reminders are logged by the person who sent them, for their own students", async () => {
    const log = (by, over = {}) => addDoc(collection(by === "admin1" ? admin() : as(by), "sendLog"), { uid: "alice", channel: "whatsapp", title: "Reminder", status: "opened", courseId: "arduino", by, at: ts(), ...over });
    for (const u of ["admin1", "teach", "ment"]) await assertSucceeds(log(u));
    for (const u of ["teach2", "alice"]) await assertFails(log(u));
    await assertFails(log("teach", { channel: "email", status: "sent" }));
    await assertFails(log("ment", { uid: "bob" }));
    await assertFails(getDocs(collection(as("teach"), "sendLog")));
    await assertFails(deleteDoc(doc(admin(), "sendLog/x")));
  });
});

describe("team applications and course feedback", () => {
  const filled = (id) => Object.fromEntries(questionsOf(id).map((q) => [q.key, q.kind === "choice" ? "yes" : q.kind === "link" ? "https://drive.google.com/x" : "An answer"]));
  const app = (committee = "it", over = {}) => ({
    ...toApplication({ name: "Alice", email: "a@example.com", whatsapp: "+201000000001", school: "School", grade: "10", enrolled: "yes", levels: ["1"], committee, answers: filled(committee) }), updatedAt: ts(), ...over,
  });
  const send = (data, uid = "alice") => setDoc(doc(as("alice"), `applications/${uid}`), data);
  test("each committee's form is accepted as the page sends it, with its own questions only", async () => {
    for (const { id } of COMMITTEES) {
      await assertSucceeds(send(app(id)));
      for (const q of questionsOf(id)) {
        const without = { ...filled(id), [q.key]: "" };
        await (q.required ? assertFails : assertSucceeds)(send(app(id, { answers: without })));
      }
      await assertFails(send(app(id, { answers: { ...filled(id), extra: "x" } })));
    }
    await assertFails(send(app("it", { committee: "marketing" })));
    await assertFails(send(app("media", { answers: { ...filled("media"), sample: "javascript:alert(1)" } })));
    await assertSucceeds(send(app("technical", { answers: { ...filled("technical"), hr: "Maybe later" } })));
  });
  test("a student writes only their own application, and only they and admins read it", async () => {
    await assertSucceeds(getDoc(doc(as("alice"), "applications/alice")));
    await assertSucceeds(send(app()));
    await assertFails(send(app(), "bob"));
    for (const bad of [{ email: "nope" }, { role: "admin" }, { grade: "9" }, { levels: ["3"] }, { committee: "hr" }]) await assertFails(send(app("it", bad)));
    for (const u of ["bob", "teach", "ment"]) await assertFails(getDoc(doc(as(u), "applications/alice")));
    await assertSucceeds(getDocs(collection(admin(), "applications")));
    await assertFails(deleteDoc(doc(as("bob"), "applications/alice")));
    await assertSucceeds(deleteDoc(doc(admin(), "applications/alice")));
  });
  test("feedback comes from the course's own students, and instructors can't read it", async () => {
    const say = (u, over = {}) => setDoc(doc(as(u), `feedback/arduino_${u}`), { uid: u, courseId: "arduino", rating: 5, mode: "online", text: "Great", updatedAt: ts(), ...over });
    await assertSucceeds(getDoc(doc(as("alice"), "feedback/arduino_alice")));
    await assertSucceeds(say("alice"));
    await assertFails(say("alice", { rating: 6 }));
    await assertFails(say("bob")); // not in the course
    await assertFails(setDoc(doc(as("bob"), "feedback/arduino_alice"), { uid: "alice", courseId: "arduino", rating: 1, mode: "online", text: "x", updatedAt: ts() }));
    for (const u of ["bob", "teach", "ment"]) await assertFails(getDoc(doc(as(u), "feedback/arduino_alice")));
    await assertFails(getDocs(collection(as("alice"), "feedback")));
    await assertSucceeds(getDocs(collection(admin(), "feedback")));
  });
});
