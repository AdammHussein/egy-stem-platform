// Comments, files in tasks, quizzes, live attendance and deleting an account (emulator). Run: npm run test:rules
import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, test } from "node:test";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { Bytes, Timestamp, addDoc, collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, serverTimestamp, setDoc, setLogLevel, updateDoc, where, writeBatch } from "firebase/firestore";

setLogLevel("silent");
let env;
const ts = serverTimestamp;
const MIN = 60_000;
const at = (min) => Timestamp.fromMillis(Date.now() + min * MIN);
before(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
  env = await initializeTestEnvironment({ projectId: "demo-egy-class", firestore: { rules: readFileSync("firestore.rules", "utf8"), host, port: Number(port) } });
});
after(async () => env?.cleanup());
const put = (path, data) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), path), data));
const as = (uid, claims) => env.authenticatedContext(uid, claims).firestore();
const admin = () => as("admin1", { role: "admin" });
const quiz = (over = {}) => ({ courseId: "arduino", title: "Quiz 1", slot: 1, count: 2, durationMin: 10, openAt: null, dueAt: null, published: true, updatedAt: ts(), ...over });
const attempt = (uid, over = {}) => ({ uid, quizId: "q1", courseId: "arduino", answers: {}, startedAt: ts(), submittedAt: null, ...over });
const comment = (uid, over = {}) => ({ sessionId: "s1", courseId: "arduino", uid, name: "Alice", staff: false, text: "Nice", live: false, createdAt: ts(), ...over });
const pdf = { slot: 0, name: "work.pdf", type: "pdf", size: 1000, parts: 1 };
const work = (over = {}) => ({ uid: "alice", taskId: "t1", courseId: "arduino", link: null, text: null, files: [pdf], status: "submitted", late: false, submittedAt: ts(), ...over });
const part = (over = {}) => ({ uid: "alice", taskId: "t1", courseId: "arduino", data: Bytes.fromUint8Array(new Uint8Array(1000)), ...over });

beforeEach(async () => {
  await env.clearFirestore();
  await Promise.all([
    put("courses/arduino", { published: true, instructorIds: ["teach"], title: { en: "Arduino" } }),
    put("courses/other", { published: true, instructorIds: ["teach2"], title: { en: "Other" } }),
    ...["alice", "amy", "bob", "teach", "teach2", "admin1"].map((u) => put(`users/${u}`, { name: `${u[0].toUpperCase()}${u.slice(1)} Hassan`, locale: "en", ageGroup: "18+" })),
    put("roles/teach", { role: "instructor", disabled: false }), put("roles/teach2", { role: "instructor", disabled: false }),
    put("enrollments/alice_arduino", { uid: "alice", courseId: "arduino", active: true, expiresAt: null }),
    put("enrollments/amy_arduino", { uid: "amy", courseId: "arduino", active: true, expiresAt: null }),
    put("sessions/s1", { courseId: "arduino", title: "S1" }),
    put("tasks/t1", { courseId: "arduino", title: "Blink", dueAt: at(1440), maxScore: 10, links: [] }),
    put("quizzes/q1", quiz({ updatedAt: at(0) })), put("quizQuestions/q1", { courseId: "arduino", items: [] }), put("quizKeys/q1", { courseId: "arduino", answers: [1, 0] }),
  ]);
});

describe("comments", () => {
  test("students write them, only the course's staff read them", async () => {
    await assertSucceeds(addDoc(collection(as("alice"), "comments"), comment("alice")));
    await assertSucceeds(addDoc(collection(as("teach"), "comments"), comment("teach", { name: "Teach Hassan", staff: true })));
    const list = (db) => getDocs(query(collection(db, "comments"), where("courseId", "==", "arduino"), where("sessionId", "==", "s1"), orderBy("createdAt", "desc")));
    for (const db of [as("teach"), admin()]) await assertSucceeds(list(db));
    for (const db of [as("alice"), as("amy"), as("bob"), as("teach2")]) await assertFails(list(db));
    await assertFails(addDoc(collection(as("bob"), "comments"), comment("bob", { name: "Bob" })));
  });
  test("nobody can pose as staff or as someone else, or show a full name", async () => {
    await assertFails(addDoc(collection(as("alice"), "comments"), comment("alice", { staff: true })));
    await assertFails(addDoc(collection(as("alice"), "comments"), comment("amy", { name: "Amy" })));
    await assertFails(addDoc(collection(as("alice"), "comments"), comment("alice", { name: "Mr. Karim" })));
    await assertFails(addDoc(collection(as("alice"), "comments"), comment("alice", { name: "Alice Hassan" })));
    await assertFails(addDoc(collection(as("alice"), "comments"), comment("alice", { text: "x".repeat(501) })));
  });
  test("staff close and delete; a student deletes only their own", async () => {
    await put("comments/a", comment("alice", { createdAt: at(0) }));
    await put("comments/b", comment("amy", { createdAt: at(0) }));
    await assertFails(deleteDoc(doc(as("alice"), "comments/b")));
    await assertSucceeds(deleteDoc(doc(as("alice"), "comments/a")));
    await assertFails(deleteDoc(doc(as("teach2"), "comments/b")));
    await assertSucceeds(deleteDoc(doc(as("teach"), "comments/b")));
    await assertFails(updateDoc(doc(as("alice"), "sessions/s1"), { commentsOff: true }));
    await assertSucceeds(updateDoc(doc(as("teach"), "sessions/s1"), { commentsOff: true }));
    await assertFails(addDoc(collection(as("alice"), "comments"), comment("alice")));
    await assertSucceeds(addDoc(collection(as("teach"), "comments"), comment("teach", { name: "Teach Hassan", staff: true })));
  });
  test("a reply tells the student; the seen mark is each staff member's own", async () => {
    const note = { uid: "alice", type: "reply", courseId: "arduino", sessionId: "s1", title: { en: "r", ar: "r" }, createdAt: ts(), readAt: null };
    await assertSucceeds(addDoc(collection(as("teach"), "notifications"), note));
    await assertSucceeds(addDoc(collection(as("teach"), "notifications"), { ...note, body: { en: "Yes", ar: "Yes" } }));
    await assertFails(addDoc(collection(as("teach"), "notifications"), { ...note, type: "grade", body: { en: "Yes", ar: "Yes" } }));
    await assertFails(addDoc(collection(as("amy"), "notifications"), note));
    await assertSucceeds(setDoc(doc(as("teach"), "staffSeen/teach"), { commentsAt: ts() }));
    await assertFails(setDoc(doc(as("alice"), "staffSeen/alice"), { commentsAt: ts() }));
  });
});

describe("files in a task", () => {
  test("a student hands in files of their own; staff open them", async () => {
    await assertSucceeds(setDoc(doc(as("alice"), "submissionFiles/t1_alice_0_0"), part()));
    await assertSucceeds(setDoc(doc(as("alice"), "submissions/t1_alice"), work()));
    await assertSucceeds(getDoc(doc(as("teach"), "submissionFiles/t1_alice_0_0")));
    await assertSucceeds(getDoc(doc(as("alice"), "submissionFiles/t1_alice_0_0")));
    for (const u of ["amy", "bob", "teach2"]) await assertFails(getDoc(doc(as(u), "submissionFiles/t1_alice_0_0")));
  });
  test("not someone else's, not too many, not too big", async () => {
    await assertFails(setDoc(doc(as("amy"), "submissionFiles/t1_alice_0_0"), part()));
    await assertFails(setDoc(doc(as("alice"), "submissionFiles/t1_alice_3_0"), part()));
    await assertFails(setDoc(doc(as("alice"), "submissionFiles/t1_alice_0_4"), part()));
    await assertFails(setDoc(doc(as("bob"), "submissionFiles/t1_bob_0_0"), part({ uid: "bob" })));
    await assertFails(setDoc(doc(as("alice"), "submissionFiles/t1_alice_0_0"), part({ data: Bytes.fromUint8Array(new Uint8Array(900_001)) })));
    await assertFails(setDoc(doc(as("alice"), "submissions/t1_alice"), work({ files: [] })));
    await assertFails(setDoc(doc(as("alice"), "submissions/t1_alice"), work({ files: [pdf, pdf, pdf, pdf] })));
    await assertFails(setDoc(doc(as("alice"), "submissions/t1_alice"), work({ files: [{ ...pdf, type: "exe" }] })));
  });
  test("a graded submission's files stay as they are", async () => {
    await put("submissionFiles/t1_alice_0_0", part());
    await put("submissions/t1_alice", work({ status: "graded", submittedAt: at(0) }));
    await assertFails(setDoc(doc(as("alice"), "submissionFiles/t1_alice_0_0"), part()));
    await assertFails(deleteDoc(doc(as("alice"), "submissionFiles/t1_alice_0_0")));
  });
});

describe("quizzes", () => {
  test("questions open only after starting, and the answers never", async () => {
    const alice = as("alice");
    await assertSucceeds(getDoc(doc(alice, "quizzes/q1")));
    await assertSucceeds(getDoc(doc(alice, "quizAttempts/q1_alice")));
    await assertFails(getDoc(doc(alice, "quizQuestions/q1")));
    await assertSucceeds(setDoc(doc(alice, "quizAttempts/q1_alice"), attempt("alice")));
    await assertSucceeds(getDoc(doc(alice, "quizQuestions/q1")));
    await assertFails(getDoc(doc(alice, "quizKeys/q1")));
    await assertFails(getDoc(doc(as("amy"), "quizQuestions/q1")));
    await assertSucceeds(getDoc(doc(as("teach"), "quizKeys/q1")));
    await assertFails(getDoc(doc(as("teach2"), "quizKeys/q1")));
  });
  test("one try: answers save until handed in, and starting again is refused", async () => {
    const mine = doc(as("alice"), "quizAttempts/q1_alice");
    await assertFails(setDoc(mine, attempt("alice", { answers: { 0: 1 } })));
    await assertSucceeds(setDoc(mine, attempt("alice")));
    await assertSucceeds(updateDoc(mine, { answers: { 0: 1 } }));
    await assertFails(updateDoc(mine, { startedAt: ts() }));
    await assertFails(setDoc(mine, attempt("alice")));
    await assertFails(deleteDoc(mine));
    await assertSucceeds(updateDoc(mine, { answers: { 0: 1, 1: 0 }, submittedAt: ts() }));
    await assertFails(updateDoc(mine, { answers: { 0: 0 } }));
    await assertFails(getDoc(doc(as("amy"), "quizAttempts/q1_alice")));
    await assertSucceeds(deleteDoc(doc(as("teach"), "quizAttempts/q1_alice")));
  });
  test("the clock is the server's", async () => {
    await put("quizAttempts/q1_alice", attempt("alice", { startedAt: at(-12) }));
    await assertFails(updateDoc(doc(as("alice"), "quizAttempts/q1_alice"), { answers: { 0: 1 } }));
    await put("quizAttempts/q1_alice", attempt("alice", { startedAt: at(-9) }));
    await assertSucceeds(updateDoc(doc(as("alice"), "quizAttempts/q1_alice"), { answers: { 0: 1 } }));
    const start = (over) => put("quizzes/q1", quiz({ updatedAt: at(0), ...over })).then(() => setDoc(doc(as("amy"), "quizAttempts/q1_amy"), attempt("amy")));
    await assertFails(start({ openAt: at(5) }));
    await assertFails(start({ dueAt: at(-5) }));
    await assertFails(start({ published: false }));
    await assertSucceeds(start({ openAt: at(-5), dueAt: at(5) }));
  });
  test("only course staff make one, all three records together", async () => {
    const save = (db, over) => {
      const b = writeBatch(db);
      b.set(doc(db, "quizzes/new"), quiz(over));
      b.set(doc(db, "quizQuestions/new"), { courseId: "arduino", items: [{ q: "Q", options: ["a", "b"] }] });
      b.set(doc(db, "quizKeys/new"), { courseId: "arduino", answers: [0] });
      return b.commit();
    };
    await assertFails(save(as("alice")));
    await assertFails(save(as("teach2")));
    await assertFails(save(as("teach"), { count: 0 }));
    await assertSucceeds(save(as("teach")));
    await assertSucceeds(save(admin()));
    await assertFails(getDocs(query(collection(as("bob"), "quizzes"), where("courseId", "==", "arduino"), where("published", "==", true))));
    await assertSucceeds(getDocs(query(collection(as("amy"), "quizzes"), where("courseId", "==", "arduino"), where("published", "==", true))));
  });
});

describe("must-pass quizzes and handouts", () => {
  const pass = (uid, over = {}) => ({ uid, quizId: "q1", courseId: "arduino", by: uid, at: ts(), ...over });
  const file = (over = {}) => ({ sessionId: "s2", courseId: "arduino", name: "notes.pdf", size: 1000, parts: 1, createdAt: ts(), ...over });
  const chunk = (over = {}) => ({ sessionId: "s2", courseId: "arduino", data: Bytes.fromUint8Array(new Uint8Array(1000)), ...over });
  beforeEach(() => Promise.all([
    put("sessions/s2", { courseId: "arduino", title: "S2", needsQuiz: "q1" }),
    put("liveLinks/s1", { courseId: "arduino", provider: "youtube", url: "https://youtu.be/aaaaaaaaaaa", youtubeId: "aaaaaaaaaaa" }),
    put("liveLinks/s2", { courseId: "arduino", provider: "youtube", url: "https://youtu.be/aaaaaaaaaaa", youtubeId: "aaaaaaaaaaa" }),
    put("handouts/s2_0", file({ createdAt: at(0) })), put("handoutFiles/s2_0_0", chunk()),
    put("quizzes/q1", quiz({ updatedAt: at(0), pass: 60, count: 5 })),
    put("quizKeys/q1", { courseId: "arduino", answers: [1, 0, 2, 1, 0], right: { 0: 1, 1: 0, 2: 2, 3: 1, 4: 0 } }),
  ]));
  const handedIn = (answers, over = {}) => put("quizAttempts/q1_alice", attempt("alice", { answers, startedAt: at(-5), submittedAt: at(-1), ...over }));
  const claim = () => setDoc(doc(as("alice"), "quizPasses/q1_alice"), pass("alice"));

  test("the lecture's link and files stay shut until the student passes", async () => {
    const alice = as("alice");
    const files = () => getDocs(query(collection(alice, "handouts"), where("courseId", "==", "arduino"), where("sessionId", "==", "s2")));
    await assertSucceeds(getDoc(doc(alice, "liveLinks/s1")));
    for (const p of ["liveLinks/s2", "handouts/s2_0", "handoutFiles/s2_0_0"]) await assertFails(getDoc(doc(alice, p)));
    await assertFails(files());
    await assertSucceeds(getDoc(doc(as("teach"), "liveLinks/s2")));
    await handedIn({ 0: 1, 1: 0, 2: 2 }); // 3 of 5 is 60%
    await assertSucceeds(claim());
    for (const p of ["liveLinks/s2", "handouts/s2_0", "handoutFiles/s2_0_0"]) await assertSucceeds(getDoc(doc(alice, p)));
    await assertSucceeds(files());
    await assertFails(getDoc(doc(as("amy"), "liveLinks/s2")));
    await assertFails(getDoc(doc(as("bob"), "liveLinks/s1")));
  });
  test("the pass is marked by the rules, only after handing in", async () => {
    await assertFails(claim()); // no attempt
    await handedIn({ 0: 1, 1: 0, 2: 0 });
    await assertFails(claim());
    await handedIn({ 0: 1, 1: 0, 2: 2 }, { submittedAt: null });
    await assertFails(claim()); // still answering
    await handedIn({ 0: 1, 1: 0, 2: 2 }, { submittedAt: null, startedAt: at(-12) });
    await assertSucceeds(claim()); // time ran out
    await assertFails(setDoc(doc(as("alice"), "quizPasses/q1_amy"), pass("amy", { by: "alice" })));
    await assertFails(deleteDoc(doc(as("alice"), "quizPasses/q1_alice")));
    await assertFails(updateDoc(doc(as("alice"), "sessions/s2"), { needsQuiz: null }));
  });
  test("staff of the course can let a student through", async () => {
    await assertFails(setDoc(doc(as("teach2"), "quizPasses/q1_amy"), pass("amy", { by: "teach2" })));
    await assertFails(setDoc(doc(as("teach"), "quizPasses/q1_bob"), pass("bob", { by: "teach" })));
    await assertSucceeds(setDoc(doc(as("teach"), "quizPasses/q1_amy"), pass("amy", { by: "teach" })));
    await assertSucceeds(getDoc(doc(as("amy"), "liveLinks/s2")));
    await assertSucceeds(getDocs(query(collection(as("teach"), "quizPasses"), where("courseId", "==", "arduino"), where("quizId", "==", "q1"))));
    await assertFails(getDoc(doc(as("alice"), "quizPasses/q1_amy")));
  });
  test("right answers open only after closing, when the instructor chose so, to those who took it", async () => {
    const see = (uid, z) => put("quizzes/q1", quiz({ updatedAt: at(0), ...z })).then(() => getDoc(doc(as(uid), "quizKeys/q1")));
    await handedIn({ 0: 1 });
    await assertFails(see("alice", { review: true, dueAt: at(5) }));
    await assertFails(see("alice", { review: false, dueAt: at(-5) }));
    await assertSucceeds(see("alice", { review: true, dueAt: at(-5) }));
    await assertFails(see("amy", { review: true, dueAt: at(-5) }));
    await assertFails(updateDoc(doc(as("teach"), "quizzes/q1"), { review: true, dueAt: null, updatedAt: ts() }));
    await assertFails(updateDoc(doc(as("teach"), "quizzes/q1"), { pass: 101, updatedAt: ts() }));
  });
  test("only course staff add and remove handouts", async () => {
    const save = (db, over, id = "s2_1") => {
      const b = writeBatch(db);
      b.set(doc(db, `handouts/${id}`), file(over));
      b.set(doc(db, `handoutFiles/${id}_0`), chunk());
      return b.commit();
    };
    for (const u of ["alice", "teach2"]) await assertFails(save(as(u)));
    await assertFails(save(as("teach"), { size: 6_000_000 }));
    await assertFails(save(as("teach"), {}, "s2_5"));
    await assertFails(save(as("teach"), {}, "s1_1"));
    await assertSucceeds(save(as("teach")));
    await assertFails(deleteDoc(doc(as("alice"), "handouts/s2_1")));
    await assertSucceeds(deleteDoc(doc(as("teach"), "handouts/s2_1")));
    await assertSucceeds(deleteDoc(doc(as("teach"), "handoutFiles/s2_1_0")));
  });
});

describe("live attendance", () => {
  const seen = (over = {}) => ({ uid: "alice", sessionId: "live", courseId: "arduino", firstSeen: ts(), lastSeen: ts(), minutes: 0, ...over });
  const begin = async (startsIn, length = 120) => {
    await put("sessions/live", { courseId: "arduino", liveAt: at(startsIn), liveDurationMin: length });
    return setDoc(doc(as("alice"), "attendance/live_alice"), seen());
  };
  test("counts from the start to 30 minutes after the end", async () => {
    await assertFails(begin(5));
    await assertFails(begin(-151));
    await assertSucceeds(begin(-149));
  });
  test("minutes can't grow faster than the clock, however many times it's written", async () => {
    await assertSucceeds(begin(-60));
    const mine = doc(as("alice"), "attendance/live_alice");
    await assertSucceeds(updateDoc(mine, { lastSeen: ts(), minutes: 1 }));
    await assertFails(updateDoc(mine, { lastSeen: ts(), minutes: 2 }));
    await put("attendance/live_alice", seen({ firstSeen: at(-40), lastSeen: at(-1), minutes: 39 }));
    await assertSucceeds(updateDoc(mine, { lastSeen: ts(), minutes: 40 }));
  });
  test("keeps how often the robot was charged", async () => {
    await assertSucceeds(begin(-30));
    const mine = doc(as("alice"), "attendance/live_alice");
    await assertSucceeds(updateDoc(mine, { lastSeen: ts(), minutes: 1, asked: 2, answered: 1 }));
    await assertFails(updateDoc(mine, { lastSeen: ts(), minutes: 1, asked: 1, answered: 2 }));
  });
  test("a recording is marked by hand", async () => {
    const mark = { uid: "alice", sessionId: "s1", courseId: "arduino", status: "recording", updatedAt: ts(), updatedBy: "teach" };
    await assertSucceeds(setDoc(doc(as("teach"), "attendanceMarks/s1_alice"), mark));
    await assertFails(setDoc(doc(as("alice"), "attendanceMarks/s1_alice"), { ...mark, updatedBy: "alice" }));
  });
});

describe("news, and the bin", () => {
  const item = (over = {}) => ({ courseId: "arduino", kind: "quiz", refId: "q9", sessionId: null, title: "Quiz 9", at: null, count: 5, minutes: 10, points: null, note: null, by: "teach", createdAt: ts(), ...over });
  test("course staff post news, and only the course's students read it", async () => {
    await assertSucceeds(setDoc(doc(as("teach"), "news/quiz_q9"), item()));
    const of = (who) => getDocs(query(collection(as(who), "news"), where("courseId", "==", "arduino")));
    await assertSucceeds(of("alice"));
    await assertFails(of("stranger"));
    await assertFails(setDoc(doc(as("alice"), "news/quiz_q8"), item({ refId: "q8", by: "alice" })));
    for (const bad of [{ kind: "ad" }, { refId: "other" }, { title: "" }, { extra: 1 }]) await assertFails(setDoc(doc(as("teach"), "news/quiz_q9"), item(bad)));
    await assertSucceeds(setDoc(doc(as("alice"), "newsSeen/alice"), { at: ts() }));
    await assertFails(getDoc(doc(as("teach"), "newsSeen/alice")));
  });
  test("deleting goes through the bin, which only an admin opens", async () => {
    await put("tasks/t9", { courseId: "arduino", title: "Old task", description: "", dueAt: at(1), maxScore: 10, links: [] });
    const entry = (by) => ({ kind: "task", title: "Old task", courseId: "arduino", items: [{ path: "tasks/t9", data: { title: "Old task" } }], unlock: [], by, deletedAt: ts() });
    const bin = (who) => { const db = as(who); const b = writeBatch(db); b.set(doc(db, "trash/x1"), entry(who)); b.delete(doc(db, "tasks/t9")); b.delete(doc(db, "news/task_t9")); return b.commit(); };
    await assertFails(bin("alice"));
    await assertSucceeds(bin("teach"));
    for (const who of ["teach", "alice"]) { await assertFails(getDoc(doc(as(who), "trash/x1"))); await assertFails(deleteDoc(doc(as(who), "trash/x1"))); }
    await assertSucceeds(getDocs(collection(admin(), "trash")));
    await assertSucceeds(deleteDoc(doc(admin(), "trash/x1")));
  });
});

describe("deleting an account", () => {
  const own = ["users/alice", "studentInfo/alice", "contacts/alice", "loginEmails/alice", "signIns/alice", "studentIds/alice", "mentoring/alice", "consents/alice", "activity/alice", "roles/alice", "applications/alice", "newsSeen/alice"];
  const lists = ["enrollments", "enrollmentRequests", "phones", "attendance", "attendanceMarks", "progress", "submissions", "submissionFiles", "grades", "courseScores", "quizAttempts", "quizPasses", "comments", "certificates", "certificateFiles", "feedback", "leaderboard", "notifications", "sendLog", "aiLogs", "aiFlags", "aiSuggestions"];
  const all = [...own, ...lists.map((n) => `${n}/x_alice`), "messages/m1"];
  const fill = () => Promise.all([...own.map((p) => put(p, { name: "Alice", web: {}, app: {}, out: [] })), ...lists.map((n) => put(`${n}/x_alice`, { uid: "alice", courseId: "arduino" })), put("messages/m1", { toUid: "alice", fromUid: "teach" })]);
  const erase = (by = "admin1") => ({ at: ts(), by });

  test("an admin can erase everything, once the account is marked removed", async () => {
    await fill();
    for (const p of ["users/alice", "submissions/x_alice", "enrollments/x_alice", "messages/m1"]) await assertFails(deleteDoc(doc(admin(), p)));
    await assertSucceeds(setDoc(doc(admin(), "removed/alice"), erase()));
    for (const n of lists.filter((x) => !/Files$/.test(x))) await assertSucceeds(getDocs(query(collection(admin(), n), where("uid", "==", "alice"))));
    const db = admin();
    const b = writeBatch(db);
    all.forEach((p) => b.delete(doc(db, p)));
    await assertSucceeds(b.commit());
    await assertFails(deleteDoc(doc(admin(), "users/bob")));
  });
  test("nobody else can, and an admin can't erase themselves", async () => {
    for (const u of ["alice", "teach"]) await assertFails(setDoc(doc(as(u), "removed/amy"), erase(u)));
    await assertFails(setDoc(doc(admin(), "removed/admin1"), erase()));
    await put("removed/alice", { at: at(0), by: "admin1" });
    await assertFails(deleteDoc(doc(as("teach"), "users/alice")));
    await assertFails(deleteDoc(doc(as("alice"), "removed/alice")));
  });
  test("the person can't make a new profile with the old sign-in", async () => {
    await put("removed/carl", { at: at(0), by: "admin1" });
    const profile = { name: "Carl", locale: "en", ageGroup: "18+", createdAt: ts() };
    await assertFails(setDoc(doc(as("carl"), "users/carl"), profile));
    await assertSucceeds(getDoc(doc(as("carl"), "removed/carl")));
    await assertSucceeds(setDoc(doc(as("dana"), "users/dana"), { ...profile, name: "Dana" }));
  });
});
