// Firestore rules tests (emulator). Run: npm run test:rules
// Proves: students can't change role/grades/points/achievements/enrollments, grades are hidden
// until published, AI suggestions can't be created or published by clients, secrets are unreadable.
import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, test } from "node:test";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import {
  Bytes, Timestamp, addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, setLogLevel, updateDoc, where, writeBatch,
} from "firebase/firestore";

setLogLevel("silent"); // expected PERMISSION_DENIED errors would otherwise flood the output

let env;
const DAY = 86400000;
const future = () => Timestamp.fromMillis(Date.now() + 7 * DAY);
const past = () => Timestamp.fromMillis(Date.now() - 2 * DAY);

before(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
  env = await initializeTestEnvironment({
    projectId: "demo-egy-stem",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host, port: Number(port) },
  });
});
after(async () => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const set = (p, d) => setDoc(doc(db, p), d);
    await Promise.all([
      set("courses/arduino", { published: true, instructorIds: ["teacher1"], title: { en: "Arduino", ar: "أردوينو" }, order: 1 }),
      set("courses/hidden", { published: false, instructorIds: [], title: { en: "Hidden" }, order: 2 }),
      set("users/alice", { name: "Alice", locale: "en", ageGroup: "8-12", leaderboardOptIn: false, createdAt: Timestamp.now() }),
      set("users/bob", { name: "Bob", locale: "ar", ageGroup: "13-17", leaderboardOptIn: false, createdAt: Timestamp.now() }),
      set("enrollments/alice_arduino", { uid: "alice", courseId: "arduino", active: true, expiresAt: null }),
      set("enrollments/carol_arduino", { uid: "carol", courseId: "arduino", active: true, expiresAt: past() }),
      set("tasks/t1", { courseId: "arduino", title: "Blink", description: "Blink an LED", dueAt: future(), maxScore: 10, links: [] }),
      set("tasks/t2", { courseId: "arduino", title: "Buzzer", description: "", dueAt: past(), maxScore: 20, links: [] }),
      set("videos/v1", { courseId: "arduino", title: "S1", r2Path: "arduino-s1" }),
      set("videoKeys/v1", { keyHex: "00112233445566778899aabbccddeeff" }),
      set("courseKeys/arduino", { keyHex: "00".repeat(32) }),
      set("devices/alice", { list: {} }),
      set("grades/t1_alice", { uid: "alice", taskId: "t1", courseId: "arduino", score: 7, maxScore: 10, feedback: "draft", published: false, gradedBy: "teacher1", source: "instructor", updatedAt: Timestamp.now() }),
      set("grades/t2_alice", { uid: "alice", taskId: "t2", courseId: "arduino", score: 18, maxScore: 20, feedback: "great", published: true, gradedBy: "teacher1", source: "instructor", updatedAt: Timestamp.now() }),
      set("submissions/t2_alice", { uid: "alice", taskId: "t2", courseId: "arduino", text: "done", status: "graded", late: false, submittedAt: past() }),
      set("aiSuggestions/s1", { submissionId: "t1_alice", taskId: "t1", uid: "alice", courseId: "arduino", score: 9, maxScore: 10, feedback: "AI", status: "pending" }),
      set("users/teacher1", { name: "T", locale: "ar", ageGroup: "18+", createdAt: Timestamp.now() }),
      set("users/admin1", { name: "Boss", locale: "ar", ageGroup: "18+", createdAt: Timestamp.now() }),
      set("consents/alice", { parentName: "P", parentPhone: "010", relation: "mother", agreed: true, status: "pending", createdAt: Timestamp.now() }),
    ]);
  });
});

const as = {
  alice: () => env.authenticatedContext("alice").firestore(),
  bob: () => env.authenticatedContext("bob").firestore(),
  carol: () => env.authenticatedContext("carol").firestore(),
  teacher: () => env.authenticatedContext("teacher1", { role: "instructor" }).firestore(),
  teacher2: () => env.authenticatedContext("teacher2", { role: "instructor" }).firestore(),
  admin: () => env.authenticatedContext("admin1", { role: "admin" }).firestore(),
  anon: () => env.unauthenticatedContext().firestore(),
  // A student who forged a claim-looking field still has no custom claim; this simulates a wrong claim.
  fakeRole: () => env.authenticatedContext("mallory", { role: "student" }).firestore(),
};

describe("users: students cannot change role, grades, points or achievements", () => {
  test("can update own name", async () => {
    await assertSucceeds(updateDoc(doc(as.alice(), "users/alice"), { name: "Alice B" }));
  });
  for (const field of ["role", "grades", "points", "achievements", "enrolledCourses"]) {
    test(`cannot set ${field}`, async () => {
      const value = field === "role" ? "admin" : field === "points" ? 9999 : ["x"];
      await assertFails(updateDoc(doc(as.alice(), "users/alice"), { [field]: value }));
    });
  }
  test("cannot create own profile with a role", async () => {
    await assertFails(setDoc(doc(as.fakeRole(), "users/mallory"), {
      name: "M", locale: "en", ageGroup: "18+", leaderboardOptIn: false, createdAt: serverTimestamp(), role: "admin",
    }));
  });
  test("can create own minimal profile", async () => {
    await assertSucceeds(setDoc(doc(as.fakeRole(), "users/mallory"), {
      name: "M", locale: "en", ageGroup: "18+", leaderboardOptIn: false, buddy: "farida", createdAt: serverTimestamp(),
    }));
  });
  test("can only choose a helper that exists", async () => {
    await assertSucceeds(updateDoc(doc(as.alice(), "users/alice"), { buddy: "farida" }));
    await assertFails(updateDoc(doc(as.alice(), "users/alice"), { buddy: "x" }));
    await assertFails(updateDoc(doc(as.bob(), "users/alice"), { buddy: "zaki" }));
  });
  test("cannot edit someone else's profile", async () => {
    await assertFails(updateDoc(doc(as.bob(), "users/alice"), { name: "hacked" }));
  });
  test("cannot give self leaderboard points", async () => {
    await assertFails(setDoc(doc(as.alice(), "leaderboard/arduino_alice"), { uid: "alice", courseId: "arduino", nickname: "A", points: 9999, updatedAt: serverTimestamp() }));
  });
});

describe("roles: only an admin can give one", () => {
  const role = (over = {}) => ({ role: "instructor", disabled: false, updatedAt: serverTimestamp(), updatedBy: "admin1", ...over });
  const put = (path, data) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), path), data));
  test("students and instructors cannot write a role, theirs or anyone's", async () => {
    await assertFails(setDoc(doc(as.alice(), "roles/alice"), role({ role: "admin", updatedBy: "alice" })));
    await assertFails(setDoc(doc(as.teacher(), "roles/teacher1"), role({ role: "admin", updatedBy: "teacher1" })));
    await assertFails(setDoc(doc(as.teacher(), "roles/bob"), role({ updatedBy: "teacher1" })));
  });
  test("an admin can, but not change their own", async () => {
    await assertSucceeds(setDoc(doc(as.admin(), "roles/bob"), role()));
    await assertFails(setDoc(doc(as.admin(), "roles/bob"), role({ role: "superuser" })));
    await assertFails(setDoc(doc(as.admin(), "roles/admin1"), role({ role: "student" })));
  });
  test("a role works at once, without a new sign-in, and wins over an old claim", async () => {
    await assertFails(getDocs(collection(as.bob(), "users")));
    await put("roles/bob", { role: "admin", disabled: false });
    await assertSucceeds(getDocs(collection(as.bob(), "users")));
    await put("roles/admin1", { role: "student", disabled: false });
    await assertFails(getDocs(collection(as.admin(), "users")));
  });
  test("a switched-off account loses its courses and its staff powers", async () => {
    await assertSucceeds(getDoc(doc(as.alice(), "tasks/t1")));
    await put("roles/alice", { role: "student", disabled: true });
    await assertFails(getDoc(doc(as.alice(), "tasks/t1")));
    await put("roles/teacher1", { role: "instructor", disabled: true });
    await assertFails(getDoc(doc(as.teacher(), "grades/t1_alice")));
  });
  test("a user can read their own role only", async () => {
    await assertSucceeds(getDoc(doc(as.alice(), "roles/alice")));
    await assertFails(getDoc(doc(as.alice(), "roles/bob")));
  });
  test("audit entries: admin adds, nobody edits", async () => {
    const e = { actorUid: "admin1", action: "setRole", details: {}, at: serverTimestamp() };
    await assertSucceeds(setDoc(doc(as.admin(), "auditLog/a1"), e));
    await assertFails(updateDoc(doc(as.admin(), "auditLog/a1"), { action: "x" }));
    await assertFails(setDoc(doc(as.alice(), "auditLog/a2"), { ...e, actorUid: "alice" }));
  });
  test("only an admin confirms a parent's consent", async () => {
    const v = (by) => ({ status: "verified", reviewedBy: by, reviewedAt: serverTimestamp() });
    await assertFails(updateDoc(doc(as.alice(), "consents/alice"), v("alice")));
    await assertFails(updateDoc(doc(as.teacher(), "consents/alice"), v("teacher1")));
    await assertSucceeds(updateDoc(doc(as.admin(), "consents/alice"), v("admin1")));
  });
});

describe("enrollments are admin-controlled", () => {
  test("student cannot create own enrollment", async () => {
    await assertFails(setDoc(doc(as.bob(), "enrollments/bob_arduino"), { uid: "bob", courseId: "arduino", active: true }));
  });
  test("student cannot re-activate or extend own enrollment", async () => {
    await assertFails(updateDoc(doc(as.carol(), "enrollments/carol_arduino"), { expiresAt: future() }));
  });
  const enr = (over = {}) => ({ uid: "bob", courseId: "arduino", active: true, expiresAt: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: "admin1", ...over });
  test("an instructor cannot enroll anyone", async () => {
    await assertFails(setDoc(doc(as.teacher(), "enrollments/bob_arduino"), enr({ updatedBy: "teacher1" })));
  });
  test("an admin activates a student, clears the request, notifies and logs it, all together", async () => {
    const db = as.admin();
    await assertSucceeds(getDoc(doc(db, "enrollments/bob_arduino")));
    const b = writeBatch(db);
    b.set(doc(db, "enrollments/bob_arduino"), enr(), { merge: true });
    b.delete(doc(db, "enrollmentRequests/bob_arduino"));
    b.set(doc(db, "notifications/n1"), { uid: "bob", type: "enrolled", courseId: "arduino", title: { en: "In", ar: "تم" }, createdAt: serverTimestamp(), readAt: null });
    b.set(doc(db, "auditLog/a1"), { actorUid: "admin1", action: "setEnrollment", details: { uid: "bob" }, at: serverTimestamp() });
    await assertSucceeds(b.commit());
    await assertSucceeds(getDoc(doc(as.bob(), "tasks/t1")));
    const { createdAt, ...off } = enr({ active: false });
    await assertSucceeds(setDoc(doc(db, "enrollments/bob_arduino"), off, { merge: true }));
    await assertFails(getDoc(doc(as.bob(), "tasks/t1")));
  });
  test("an enrollment must match its id, a real user and a real course", async () => {
    await assertFails(setDoc(doc(as.admin(), "enrollments/bob_arduino"), enr({ uid: "carol" })));
    await assertFails(setDoc(doc(as.admin(), "enrollments/ghost_arduino"), enr({ uid: "ghost" })));
    await assertFails(setDoc(doc(as.admin(), "enrollments/bob_nope"), enr({ courseId: "nope" })));
  });
  test("student reads own enrollment, not others", async () => {
    await assertSucceeds(getDocs(query(collection(as.alice(), "enrollments"), where("uid", "==", "alice"))));
    await assertFails(getDoc(doc(as.bob(), "enrollments/alice_arduino")));
  });
  test("instructor reads enrollments of a course they teach", async () => {
    await assertSucceeds(getDocs(query(collection(as.teacher(), "enrollments"), where("courseId", "==", "arduino"))));
    await assertFails(getDocs(query(collection(as.teacher2(), "enrollments"), where("courseId", "==", "arduino"))));
  });
  test("student may only request to join, for themselves", async () => {
    const ask = () => setDoc(doc(as.bob(), "enrollmentRequests/bob_arduino"), { uid: "bob", courseId: "arduino", createdAt: serverTimestamp() });
    await assertFails(ask()); // under 18, and no guardian's details yet
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "studentInfo/bob"), { parentPhone: "+201001234569" }));
    await assertSucceeds(ask());
    await assertFails(setDoc(doc(as.bob(), "enrollmentRequests/alice_arduino"), { uid: "alice", courseId: "arduino", createdAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as.bob(), "enrollmentRequests/bob_arduino"), { uid: "bob", courseId: "arduino", createdAt: serverTimestamp(), active: true }));
  });
});

describe("grades: invisible until published, never writable by students", () => {
  test("student cannot read an unpublished grade", async () => {
    await assertFails(getDoc(doc(as.alice(), "grades/t1_alice")));
  });
  test("student can read a published grade", async () => {
    await assertSucceeds(getDoc(doc(as.alice(), "grades/t2_alice")));
  });
  test("student query must filter on published == true", async () => {
    await assertFails(getDocs(query(collection(as.alice(), "grades"), where("uid", "==", "alice"))));
    await assertSucceeds(getDocs(query(collection(as.alice(), "grades"), where("uid", "==", "alice"), where("published", "==", true))));
  });
  test("student cannot write or publish grades", async () => {
    await assertFails(updateDoc(doc(as.alice(), "grades/t1_alice"), { published: true }));
    await assertFails(updateDoc(doc(as.alice(), "grades/t2_alice"), { score: 20 }));
    await assertFails(setDoc(doc(as.alice(), "grades/t1_alice"), {
      uid: "alice", taskId: "t1", courseId: "arduino", score: 10, maxScore: 10, published: true, gradedBy: "alice", source: "instructor", updatedAt: serverTimestamp(),
    }));
  });
  test("students cannot read other students' published grades", async () => {
    await assertFails(getDoc(doc(as.bob(), "grades/t2_alice")));
  });
  const grade = (over = {}) => ({
    uid: "alice", taskId: "t1", courseId: "arduino", score: 8, maxScore: 10, feedback: "ok",
    published: false, gradedBy: "teacher1", source: "instructor", updatedAt: serverTimestamp(), ...over,
  });
  test("instructor of the course can grade and publish", async () => {
    await assertSucceeds(setDoc(doc(as.teacher(), "grades/t1_alice"), grade({ published: true })));
  });
  test("instructor of another course cannot grade", async () => {
    await assertFails(setDoc(doc(as.teacher2(), "grades/t1_alice"), grade({ gradedBy: "teacher2" })));
  });
  test("score above max or wrong maxScore is rejected", async () => {
    await assertFails(setDoc(doc(as.teacher(), "grades/t1_alice"), grade({ score: 11 })));
    await assertFails(setDoc(doc(as.teacher(), "grades/t1_alice"), grade({ maxScore: 100, score: 50 })));
  });
  test("grade must be attributed to the instructor writing it", async () => {
    await assertFails(setDoc(doc(as.teacher(), "grades/t1_alice"), grade({ gradedBy: "someone-else" })));
  });
});

describe("AI suggestions are never published without instructor approval", () => {
  test("only course staff can store a suggestion, and only as pending", async () => {
    const s = (over = {}) => ({ submissionId: "t1_alice", taskId: "t1", uid: "alice", courseId: "arduino", score: 7, maxScore: 10, feedback: "ok", provider: "keywords", status: "pending", createdAt: serverTimestamp(), ...over });
    await assertSucceeds(setDoc(doc(as.teacher(), "aiSuggestions/s2"), s()));
    await assertFails(setDoc(doc(as.teacher(), "aiSuggestions/s3"), s({ status: "approved" })));
    await assertFails(setDoc(doc(as.alice(), "aiSuggestions/s3"), s()));
    await assertFails(setDoc(doc(as.teacher2(), "aiSuggestions/s3"), s()));
  });
  test("students cannot read suggestions", async () => {
    await assertFails(getDoc(doc(as.alice(), "aiSuggestions/s1")));
  });
  test("students cannot approve a suggestion", async () => {
    await assertFails(updateDoc(doc(as.alice(), "aiSuggestions/s1"), { status: "approved", reviewedBy: "alice", reviewedAt: serverTimestamp() }));
  });
  test("a suggestion cannot carry a published flag or change its score", async () => {
    await assertFails(updateDoc(doc(as.teacher(), "aiSuggestions/s1"), { published: true }));
    await assertFails(updateDoc(doc(as.teacher(), "aiSuggestions/s1"), { score: 10 }));
  });
  test("instructor approval = instructor writes the grade + marks the suggestion approved", async () => {
    const db = as.teacher();
    const b = writeBatch(db);
    b.set(doc(db, "grades/t1_alice"), {
      uid: "alice", taskId: "t1", courseId: "arduino", score: 9, maxScore: 10, feedback: "AI", published: true,
      gradedBy: "teacher1", source: "ai-approved", suggestionId: "s1", updatedAt: serverTimestamp(),
    });
    b.update(doc(db, "aiSuggestions/s1"), { status: "approved", reviewedBy: "teacher1", reviewedAt: serverTimestamp() });
    await assertSucceeds(b.commit());
  });
  test("an approved suggestion cannot be re-opened", async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "aiSuggestions/s1"), { status: "approved" }));
    await assertFails(updateDoc(doc(as.teacher(), "aiSuggestions/s1"), { status: "rejected", reviewedBy: "teacher1", reviewedAt: serverTimestamp() }));
  });
});

describe("submissions", () => {
  const sub = (over = {}) => ({ uid: "alice", taskId: "t1", courseId: "arduino", link: "https://scratch.mit.edu/projects/1", status: "submitted", late: false, submittedAt: serverTimestamp(), ...over });
  test("enrolled student submits own work", async () => {
    await assertSucceeds(setDoc(doc(as.alice(), "submissions/t1_alice"), sub()));
  });
  test("not-enrolled or expired student cannot submit", async () => {
    await assertFails(setDoc(doc(as.bob(), "submissions/t1_bob"), sub({ uid: "bob" })));
    await assertFails(setDoc(doc(as.carol(), "submissions/t1_carol"), sub({ uid: "carol" })));
  });
  test("student cannot mark own submission graded or attach a score", async () => {
    await assertFails(setDoc(doc(as.alice(), "submissions/t1_alice"), sub({ status: "graded" })));
    await assertFails(setDoc(doc(as.alice(), "submissions/t1_alice"), { ...sub(), score: 10 }));
  });
  test("late flag must be honest", async () => {
    await assertFails(setDoc(doc(as.alice(), "submissions/t1_alice"), sub({ late: true })));
  });
  test("graded submission is locked", async () => {
    await assertFails(updateDoc(doc(as.alice(), "submissions/t2_alice"), { text: "changed", late: true, submittedAt: serverTimestamp() }));
  });
  test("staff can lock or unlock a submission but never edit the student's work", async () => {
    await assertSucceeds(updateDoc(doc(as.teacher(), "submissions/t2_alice"), { status: "submitted" }));
    await assertFails(updateDoc(doc(as.teacher(), "submissions/t2_alice"), { text: "changed" }));
    await assertFails(updateDoc(doc(as.teacher2(), "submissions/t2_alice"), { status: "submitted" }));
  });
  test("links must be https", async () => {
    await assertFails(setDoc(doc(as.alice(), "submissions/t1_alice"), sub({ link: "javascript:alert(1)" })));
  });
});

describe("secrets and server state", () => {
  for (const p of ["videoKeys/v1", "courseKeys/arduino", "devices/alice"]) {
    test(`${p} unreadable and unwritable by everyone`, async () => {
      for (const who of ["alice", "teacher", "admin"]) {
        await assertFails(getDoc(doc(as[who](), p)));
        await assertFails(setDoc(doc(as[who](), p), { x: 1 }));
      }
    });
  }
  test("students cannot reset their own devices", async () => {
    await assertFails(deleteDoc(doc(as.alice(), "devices/alice")));
  });
  test("activity: a student can add only today, once", async () => {
    const day = (h) => new Date(Date.now() + h * 3600_000).toISOString().slice(0, 10);
    const ref = doc(as.alice(), "activity/alice");
    await assertFails(setDoc(ref, { days: ["2020-01-01"], lastAt: serverTimestamp() }));
    await assertFails(setDoc(ref, { days: ["2020-01-01", day(2)], lastAt: serverTimestamp() }));
    await assertSucceeds(setDoc(ref, { days: [day(2)], lastAt: serverTimestamp() }));
    await assertSucceeds(setDoc(ref, { days: [day(2)], lastAt: serverTimestamp() }));
    await assertFails(setDoc(ref, { days: [day(2), day(2)], lastAt: serverTimestamp() }));
    await assertFails(setDoc(ref, { days: [day(2), day(48)], lastAt: serverTimestamp() }));
    await assertFails(getDoc(doc(as.bob(), "activity/alice")));
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "activity/alice"), { days: ["2020-01-01"], lastAt: past() }));
    await assertSucceeds(setDoc(ref, { days: ["2020-01-01", day(2)], lastAt: serverTimestamp() }));
  });
  test("leaderboard: staff add opted-in students only; a student can only leave", async () => {
    const e = { uid: "alice", courseId: "arduino", nickname: "Ali", points: 20, updatedAt: serverTimestamp() };
    await assertFails(setDoc(doc(as.teacher(), "leaderboard/arduino_alice"), e));
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "users/alice"), { leaderboardOptIn: true }));
    await assertSucceeds(setDoc(doc(as.teacher(), "leaderboard/arduino_alice"), e));
    await assertFails(updateDoc(doc(as.alice(), "leaderboard/arduino_alice"), { points: 999 }));
    await assertFails(getDoc(doc(as.bob(), "leaderboard/arduino_alice")));
    await assertSucceeds(deleteDoc(doc(as.alice(), "leaderboard/arduino_alice")));
  });
  test("notifications: staff to a student of their course only", async () => {
    const n = (over = {}) => ({ uid: "alice", type: "grade", courseId: "arduino", taskId: "t1", title: { en: "g", ar: "g" }, createdAt: serverTimestamp(), readAt: null, ...over });
    await assertSucceeds(addDoc(collection(as.teacher(), "notifications"), n()));
    await assertFails(addDoc(collection(as.teacher(), "notifications"), n({ uid: "bob" })));
    await assertFails(addDoc(collection(as.alice(), "notifications"), n()));
  });
  test("assistant log: own, enrolled, and with a parent's consent under 18", async () => {
    const l = (uid, over = {}) => ({ uid, courseId: "arduino", question: "q", answer: "a", locale: "ar", grounded: true, flagged: false, sources: [], provider: "notes", createdAt: serverTimestamp(), ...over });
    await assertFails(addDoc(collection(as.alice(), "aiLogs"), l("alice"))); // consent still pending
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "consents/alice"), { status: "verified" }));
    await assertSucceeds(setDoc(doc(as.alice(), "aiLogs/l1"), l("alice")));
    await assertFails(updateDoc(doc(as.alice(), "aiLogs/l1"), { answer: "x" }));
    await assertFails(deleteDoc(doc(as.alice(), "aiLogs/l1")));
    await assertFails(addDoc(collection(as.bob(), "aiLogs"), l("bob")));
    await assertFails(addDoc(collection(as.alice(), "aiLogs"), l("bob")));
  });
});

describe("catalog", () => {
  test("anyone can read a published course; only admin/teacher can read unpublished", async () => {
    await assertSucceeds(getDoc(doc(as.anon(), "courses/arduino")));
    await assertFails(getDoc(doc(as.alice(), "courses/hidden")));
    await assertSucceeds(getDoc(doc(as.admin(), "courses/hidden")));
  });
  test("students cannot create courses; instructors cannot publish or add instructors", async () => {
    await assertFails(setDoc(doc(as.alice(), "courses/x"), { published: true }));
    await assertFails(updateDoc(doc(as.teacher(), "courses/arduino"), { instructorIds: ["teacher1", "teacher2"] }));
    await assertSucceeds(updateDoc(doc(as.teacher(), "courses/arduino"), { description: { en: "Updated" } }));
  });
  test("a course cover is a small picture or an https link; everyone can see it", async () => {
    const cover = (coverUrl) => setDoc(doc(as.admin(), "courses/arduino"), { coverUrl }, { merge: true });
    await assertSucceeds(cover("data:image/webp;base64," + "A".repeat(150000)));
    await assertSucceeds(getDoc(doc(as.anon(), "courses/arduino")));
    await assertSucceeds(cover("https://example.com/a.png"));
    await assertSucceeds(cover(null));
    await assertFails(cover("data:image/webp;base64," + "A".repeat(210000)));
    await assertFails(cover("data:text/html;base64," + "A".repeat(100)));
    await assertFails(cover("javascript:alert(1)//" + "A".repeat(20)));
    await assertFails(updateDoc(doc(as.alice(), "courses/arduino"), { coverUrl: "https://example.com/a.png" }));
  });
  test("tasks readable only by enrolled students and course staff", async () => {
    await assertSucceeds(getDoc(doc(as.alice(), "tasks/t1")));
    await assertFails(getDoc(doc(as.bob(), "tasks/t1")));
    await assertFails(getDoc(doc(as.carol(), "tasks/t1")));
  });
});

describe("progress", () => {
  const p = (over = {}) => ({ uid: "alice", videoId: "v1", courseId: "arduino", sessionId: "s1", position: 30, duration: 600, watchedSeconds: 30, completed: false, updatedAt: serverTimestamp(), ...over });
  test("enrolled student records progress", async () => {
    await assertSucceeds(setDoc(doc(as.alice(), "progress/alice_v1"), p()));
  });
  test("cannot fake a completed video", async () => {
    await assertFails(setDoc(doc(as.alice(), "progress/alice_v1"), p({ watchedSeconds: 600, completed: true })));
    await assertFails(setDoc(doc(as.alice(), "progress/alice_v1"), p({ completed: true })));
  });
  test("cannot record progress for someone else or a course you're not in", async () => {
    await assertFails(setDoc(doc(as.bob(), "progress/alice_v1"), p()));
    await assertFails(setDoc(doc(as.bob(), "progress/bob_v1"), p({ uid: "bob" })));
  });
});

describe("communication", () => {
  test("instructor messages an enrolled student of their course", async () => {
    await assertSucceeds(addDoc(collection(as.teacher(), "messages"), { toUid: "alice", fromUid: "teacher1", courseId: "arduino", body: "Well done", createdAt: serverTimestamp(), readAt: null }));
    await assertFails(addDoc(collection(as.teacher2(), "messages"), { toUid: "alice", fromUid: "teacher2", courseId: "arduino", body: "hi", createdAt: serverTimestamp(), readAt: null }));
  });
  test("students cannot send messages or announcements", async () => {
    await assertFails(addDoc(collection(as.alice(), "messages"), { toUid: "bob", fromUid: "alice", courseId: "arduino", body: "hi", createdAt: serverTimestamp(), readAt: null }));
    await assertFails(addDoc(collection(as.alice(), "announcements"), { courseId: "arduino", title: "x", body: "y", createdBy: "alice", createdAt: serverTimestamp() }));
  });
  test("only admins post global announcements", async () => {
    const a = (by) => ({ courseId: null, title: "Hi", body: "All", createdBy: by, createdAt: serverTimestamp() });
    await assertFails(addDoc(collection(as.teacher(), "announcements"), a("teacher1")));
    await assertSucceeds(addDoc(collection(as.admin(), "announcements"), a("admin1")));
  });
});

describe("live classes", () => {
  const YT = "dQw4w9WgXcQ";
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await Promise.all([
        setDoc(doc(db, "sessions/live1"), { courseId: "arduino", order: 1, title: "Live", liveAt: Timestamp.now(), liveDurationMin: 60 }),
        setDoc(doc(db, "sessions/later"), { courseId: "arduino", order: 2, title: "Later", liveAt: future(), liveDurationMin: 60 }),
        setDoc(doc(db, "liveLinks/live1"), { courseId: "arduino", provider: "youtube", url: `https://youtu.be/${YT}`, youtubeId: YT }),
      ]);
    });
  });
  const link = (over = {}) => ({ courseId: "arduino", provider: "youtube", url: `https://youtu.be/${YT}`, youtubeId: YT, updatedAt: serverTimestamp(), ...over });
  const att = (uid, sessionId, over = {}) => ({
    uid, sessionId, courseId: "arduino", firstSeen: serverTimestamp(), lastSeen: serverTimestamp(), minutes: 0, ...over,
  });

  test("only enrolled students and course staff can read the live link", async () => {
    await assertSucceeds(getDoc(doc(as.alice(), "liveLinks/live1")));
    await assertSucceeds(getDoc(doc(as.teacher(), "liveLinks/live1")));
    await assertFails(getDoc(doc(as.bob(), "liveLinks/live1")));
    await assertFails(getDoc(doc(as.carol(), "liveLinks/live1"))); // expired enrollment
    await assertFails(getDoc(doc(as.anon(), "liveLinks/live1")));
  });
  test("only the course's instructor can set a live link, and it must be valid", async () => {
    await assertSucceeds(setDoc(doc(as.teacher(), "liveLinks/later"), link()));
    await assertFails(setDoc(doc(as.teacher2(), "liveLinks/later"), link()));
    await assertFails(setDoc(doc(as.alice(), "liveLinks/later"), link()));
    await assertFails(setDoc(doc(as.teacher(), "liveLinks/later"), link({ url: "http://youtu.be/x" })));
    await assertFails(setDoc(doc(as.teacher(), "liveLinks/later"), link({ youtubeId: "bad id" })));
  });
  test("attendance: enrolled student, during the class window only", async () => {
    await assertSucceeds(setDoc(doc(as.alice(), "attendance/live1_alice"), att("alice", "live1")));
    await assertFails(setDoc(doc(as.bob(), "attendance/live1_bob"), att("bob", "live1")));
    await assertFails(setDoc(doc(as.alice(), "attendance/later_alice"), att("alice", "later")));
    await assertFails(setDoc(doc(as.alice(), "attendance/live1_alice"), att("alice", "live1", { minutes: 30 })));
    await assertFails(setDoc(doc(as.alice(), "attendance/live1_bob"), att("bob", "live1")));
  });
  test("attendance minutes can't outrun the clock", async () => {
    await assertSucceeds(setDoc(doc(as.alice(), "attendance/live1_alice"), att("alice", "live1")));
    await assertFails(updateDoc(doc(as.alice(), "attendance/live1_alice"), { lastSeen: serverTimestamp(), minutes: 30 }));
    await assertSucceeds(updateDoc(doc(as.alice(), "attendance/live1_alice"), { lastSeen: serverTimestamp(), minutes: 1 }));
  });
  test("a student can check their own attendance before it exists, not someone else's", async () => {
    await assertSucceeds(getDoc(doc(as.alice(), "attendance/live1_alice")));
    await assertFails(getDoc(doc(as.bob(), "attendance/live1_alice")));
  });
  test("staff see attendance; other students don't", async () => {
    await assertSucceeds(setDoc(doc(as.alice(), "attendance/live1_alice"), att("alice", "live1")));
    await assertSucceeds(getDoc(doc(as.teacher(), "attendance/live1_alice")));
    await assertFails(getDoc(doc(as.bob(), "attendance/live1_alice")));
  });
});

describe("student records, mentors, attendance marks and course scores", () => {
  const put = (path, data) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), path), data));
  const mentor = (uid = "mentor1") => env.authenticatedContext(uid).firestore();
  const info = (over = {}) => ({
    nameAr: "أليس محمد", nameEn: "Alice Mohamed", email: "a@example.com", governorate: "Giza", school: "STEM October",
    gradeLevel: "Grade 7", parentName: "Mona", parentPhone: "+201001234569", relation: "mother", updatedAt: serverTimestamp(), ...over,
  });
  const assign = (by, over = {}) => ({ mentors: { arduino: "mentor1" }, mentorUids: ["mentor1"], courseId: "arduino", updatedAt: serverTimestamp(), updatedBy: by, ...over });
  const mark = (over = {}) => ({ uid: "alice", sessionId: "s1", courseId: "arduino", status: "present", updatedAt: serverTimestamp(), updatedBy: "teacher1", ...over });
  const scores = (over = {}) => ({
    uid: "alice", courseId: "arduino", inWorkshop: true, workshop: 25, quizzes: [20, null, 15], project: 28, projectBonus: 5,
    published: false, updatedAt: serverTimestamp(), updatedBy: "teacher1", ...over,
  });
  beforeEach(async () => {
    await put("roles/mentor1", { role: "mentor", disabled: false });
    await put("roles/mentor2", { role: "mentor", disabled: false });
    await put("sessions/s1", { courseId: "arduino", title: "S1", order: 1 });
    await put("sessions/other", { courseId: "hidden", title: "X", order: 1 });
    await put("attendance/s1_alice", { uid: "alice", sessionId: "s1", courseId: "arduino", minutes: 60 });
    await put("attendance/s1_bob", { uid: "bob", sessionId: "s1", courseId: "arduino", minutes: 5 });
    await put("mentoring/alice", { mentors: { arduino: "mentor1" }, mentorUids: ["mentor1"], courseId: "arduino" });
    await put("studentInfo/alice", { nameAr: "أليس", parentPhone: "010" });
    await put("contacts/alice", { whatsapp: "+201001234567" });
    await put("contacts/bob", { whatsapp: "+201001234568" });
  });

  test("online or full course: grading staff and admins choose it, and change nothing else", async () => {
    const put = (db, by, over) => updateDoc(doc(db, "enrollments/alice_arduino"), { mode: "online", updatedAt: serverTimestamp(), updatedBy: by, ...over });
    await assertSucceeds(put(as.teacher(), "teacher1"));
    await assertSucceeds(put(as.admin(), "admin1", { mode: "full" }));
    await assertFails(put(as.teacher(), "teacher1", { mode: "vip" }));
    await assertFails(put(as.teacher(), "teacher1", { active: false }));
    await assertFails(put(as.teacher(), "teacher1", { expiresAt: future() }));
    await assertFails(put(as.teacher2(), "teacher2"));
    await assertFails(put(as.alice(), "alice", { mode: "online" }));
    await assertFails(put(mentor(), "mentor1"));
  });
  test("task scores and workshop days are typed by course staff only, within limits", async () => {
    const save = (db, over) => setDoc(doc(db, "courseScores/arduino_alice"), scores(over));
    await assertSucceeds(save(as.teacher(), { tasks: [10, null, 7.5], workshopDays: [true, false] }));
    // The fullest record, saved together with the student's type as the page does: still inside the rules' limits.
    const db = as.teacher();
    const batch = writeBatch(db);
    batch.set(doc(db, "courseScores/arduino_alice"), scores({ tasks: Array(15).fill(5), workshopDays: Array(10).fill(true), quizzes: Array(10).fill(20) }));
    batch.update(doc(db, "enrollments/alice_arduino"), { mode: "full", updatedAt: serverTimestamp(), updatedBy: "teacher1" });
    await assertSucceeds(batch.commit());
    for (const bad of [{ tasks: Array(16).fill(1) }, { tasks: "10" }, { workshopDays: ["yes"] }, { workshopDays: Array(11).fill(true) }]) await assertFails(save(as.teacher(), bad));
    await assertFails(save(as.alice(), { tasks: [10], updatedBy: "alice" }));
  });
  test("a task says which of the course's tasks it is", async () => {
    const task = (slot) => updateDoc(doc(as.teacher(), "tasks/t1"), { slot });
    for (const slot of [0, 1, 15]) await assertSucceeds(task(slot));
    for (const slot of [-1, 16, "1", 1.5]) await assertFails(task(slot));
  });
  test("certificates: admins store them, and only their own student reads them", async () => {
    const card = (by, over) => ({ uid: "alice", courseId: "arduino", updatedAt: serverTimestamp(), updatedBy: by, ...over });
    const pdf = { name: "EG26-0001.pdf", size: 1_700_000, parts: 2 };
    const save = (db, over, by = "admin1") => setDoc(doc(db, "certificates/arduino_alice"), card(by, over));
    const piece = (db, id, bytes, over) => setDoc(doc(db, `certificateFiles/${id}`), { uid: "alice", courseId: "arduino", data: Bytes.fromUint8Array(new Uint8Array(bytes)), ...over });
    await assertSucceeds(save(as.admin(), { imageUrl: "https://ik.imagekit.io/x/a.png", pdf, jpeg: { name: "a.png", size: 5, parts: 1, w: 20, h: 14 } }));
    await assertSucceeds(piece(as.admin(), "arduino_alice_pdf0", 900000));
    await assertSucceeds(piece(as.admin(), "arduino_alice_jpeg0", 10));
    for (const bad of [{ imageUrl: "http://x.com/a.png" }, { imageUrl: 5 }, { pdf: { ...pdf, parts: 6 } }, { pdf: "x" }, { note: "x" }, { uid: "bob" }]) await assertFails(save(as.admin(), bad));
    await assertFails(setDoc(doc(as.admin(), "certificates/arduino_bob"), card("admin1", { uid: "bob" }))); // not in the course
    await assertFails(piece(as.admin(), "arduino_alice_pdf1", 900001));
    await assertFails(piece(as.admin(), "arduino_alice_pdf5", 10));
    await assertFails(piece(as.admin(), "arduino_alice_pdf1", 10, { uid: "bob" }));
    await assertFails(piece(as.admin(), "arduino_alice_pdf1", 0, { data: "text" }));

    const mine = (db, uid) => getDocs(query(collection(db, "certificates"), where("uid", "==", uid), where("shared", "==", true)));
    // Uploaded, but not given to the student yet.
    await assertFails(getDoc(doc(as.alice(), "certificates/arduino_alice")));
    await assertFails(getDoc(doc(as.alice(), "certificateFiles/arduino_alice_pdf0")));
    await assertFails(updateDoc(doc(as.alice(), "certificates/arduino_alice"), { shared: true, updatedAt: serverTimestamp(), updatedBy: "alice" }));
    await assertFails(updateDoc(doc(as.admin(), "certificates/arduino_alice"), { shared: "yes", updatedAt: serverTimestamp(), updatedBy: "admin1" }));
    await assertSucceeds(updateDoc(doc(as.admin(), "certificates/arduino_alice"), { shared: true, updatedAt: serverTimestamp(), updatedBy: "admin1" }));
    const note = (db) => setDoc(doc(collection(db, "notifications")), { uid: "alice", type: "certificate", courseId: "arduino", title: { en: "x", ar: "x" }, createdAt: serverTimestamp(), readAt: null });
    await assertSucceeds(note(as.admin()));
    await assertFails(note(as.teacher()));
    await assertSucceeds(mine(as.alice(), "alice"));
    await assertSucceeds(getDoc(doc(as.alice(), "certificateFiles/arduino_alice_pdf0")));
    for (const db of [as.bob(), as.teacher(), mentor(), as.anon()]) {
      await assertFails(mine(db, "alice"));
      await assertFails(getDoc(doc(db, "certificates/arduino_alice")));
      await assertFails(getDoc(doc(db, "certificateFiles/arduino_alice_pdf0")));
    }
    for (const [db, by] of [[as.alice(), "alice"], [as.teacher(), "teacher1"]]) {
      await assertFails(save(db, { pdf }, by));
      await assertFails(piece(db, "arduino_alice_pdf1", 10));
      await assertFails(deleteDoc(doc(db, "certificates/arduino_alice")));
    }
    await assertSucceeds(deleteDoc(doc(as.admin(), "certificateFiles/arduino_alice_pdf0")));
    await assertSucceeds(deleteDoc(doc(as.admin(), "certificates/arduino_alice")));
  });
  test("a student saves their own details; only they and admins read them", async () => {
    await assertSucceeds(setDoc(doc(as.alice(), "studentInfo/alice"), info()));
    await assertFails(setDoc(doc(as.alice(), "studentInfo/bob"), info()));
    await assertFails(setDoc(doc(as.alice(), "studentInfo/alice"), info({ email: "nope" })));
    await assertFails(setDoc(doc(as.alice(), "studentInfo/alice"), info({ nationalId: "1" })));
    await assertSucceeds(getDoc(doc(as.admin(), "studentInfo/alice")));
    for (const db of [as.bob(), as.teacher(), mentor()]) await assertFails(getDoc(doc(db, "studentInfo/alice")));
  });
  test("an admin corrects a student's details, within the same limits; other staff can't", async () => {
    const phone = (db, uid, whatsapp = "+201009998887") => setDoc(doc(db, `contacts/${uid}`), { whatsapp, updatedAt: serverTimestamp() });
    await assertSucceeds(setDoc(doc(as.admin(), "studentInfo/alice"), info({ school: "New school" })));
    await assertSucceeds(phone(as.admin(), "alice"));
    await assertFails(setDoc(doc(as.admin(), "studentInfo/alice"), info({ nameEn: "" })));
    await assertFails(setDoc(doc(as.admin(), "studentInfo/alice"), info({ note: "x" })));
    await assertFails(phone(as.admin(), "alice", "call me"));
    await assertFails(setDoc(doc(as.admin(), "studentInfo/nobody"), info())); // never signed up
    await assertFails(phone(as.admin(), "nobody"));
    await assertSucceeds(updateDoc(doc(as.admin(), "users/alice"), { name: "Alice Adel", ageGroup: "13-17" }));
    await assertFails(updateDoc(doc(as.admin(), "users/alice"), { ageGroup: "99" }));
    await assertFails(updateDoc(doc(as.admin(), "users/alice"), { role: "admin" }));
    await assertFails(updateDoc(doc(as.admin(), "users/alice"), { buddy: "zaki" }));
    await assertFails(updateDoc(doc(as.alice(), "users/alice"), { ageGroup: "18+" })); // it decides whether a guardian must agree
    for (const db of [as.bob(), as.teacher(), mentor()]) {
      await assertFails(setDoc(doc(db, "studentInfo/alice"), info()));
      await assertFails(phone(db, "alice"));
      await assertFails(updateDoc(doc(db, "users/alice"), { name: "X" }));
    }
  });
  test("a sign-in email is the student's own, and only admins see it", async () => {
    const alice = env.authenticatedContext("alice", { email: "alice@example.com" }).firestore();
    const save = (db, uid, data) => setDoc(doc(db, `loginEmails/${uid}`), data);
    await assertSucceeds(save(alice, "alice", { email: "alice@example.com" }));
    await assertFails(save(alice, "alice", { email: "other@example.com" }));
    await assertFails(save(alice, "alice", { email: "alice@example.com", note: "x" }));
    await assertFails(save(alice, "bob", { email: "alice@example.com" }));
    await assertFails(save(as.admin(), "alice", { email: "alice@example.com" }));
    await assertSucceeds(getDoc(doc(as.admin(), "loginEmails/alice")));
    for (const db of [as.bob(), as.teacher(), mentor(), as.anon()]) await assertFails(getDoc(doc(db, "loginEmails/alice")));
  });
  test("under 18: a guardian is required, with a number of their own", async () => {
    const save = (over) => setDoc(doc(as.alice(), "studentInfo/alice"), info(over));
    const none = { parentName: "", parentPhone: "", relation: "" };
    await assertFails(save(none));
    await assertFails(save({ relation: "" }));
    await assertFails(save({ parentPhone: "+201001234567" })); // alice's own WhatsApp
    await assertFails(setDoc(doc(as.admin(), "studentInfo/alice"), info({ parentPhone: "+201001234567" })));
    await assertSucceeds(setDoc(doc(as.admin(), "studentInfo/alice"), info(none))); // an admin may not know them yet
    await assertSucceeds(save());
    await assertFails(setDoc(doc(as.alice(), "contacts/alice"), { whatsapp: "+201001234569", updatedAt: serverTimestamp() })); // now the guardian's
    await put("users/alice", { name: "Alice", locale: "en", ageGroup: "18+", createdAt: Timestamp.now() });
    await assertSucceeds(save(none));
  });
  test("a phone number is digits with its country code", async () => {
    const save = (whatsapp) => setDoc(doc(as.alice(), "contacts/alice"), { whatsapp, updatedAt: serverTimestamp() });
    for (const ok of ["+201112345678", "+966501234567", "+12025550123"]) await assertSucceeds(save(ok));
    for (const no of ["01001234567", "+20 100 123 4567", "+201301234567", "+20100123456", "+966abc", "+0123456789", 201001234567]) await assertFails(save(no));
  });
  test("a student is signed in on one device at a time", async () => {
    const from = (uid, at) => env.authenticatedContext(uid, { auth_time: at }).firestore();
    const seen = Timestamp.fromMillis(Date.now() - DAY);
    const old = (id) => ({ id, name: "Chrome", seen });
    const now = (id, over) => ({ id, name: "Chrome", seen: serverTimestamp(), ...over });
    const save = (db, data, uid = "alice") => setDoc(doc(db, `signIns/${uid}`), { web: {}, app: {}, out: [], ...data });
    const opens = (db) => getDoc(doc(db, "tasks/t1"));

    await assertSucceeds(opens(from("alice", 1))); // no list yet
    await assertFails(save(from("alice", 1), { web: { 2: now("b") } })); // someone else's sign-in
    await assertFails(save(from("alice", 1), { web: { 1: now("a") } }, "bob"));
    await assertFails(save(from("alice", 1), { web: { 1: now("a", { seen }) } }));
    await assertFails(save(from("alice", 1), { web: { 1: now("a", { x: 1 }) } }));
    await assertFails(save(from("alice", 1), { web: { 1: now("a") }, out: ["5"] }));
    await assertSucceeds(save(from("alice", 1), { web: { 1: now("a") } }));
    await assertFails(opens(from("alice", 2)));

    await assertFails(save(from("alice", 2), { web: { 1: old("a"), 2: now("b") } })); // the second
    await assertFails(save(from("alice", 2), { web: { 1: old("a") }, app: { 2: now("b") } })); // nor as an app
    await assertFails(save(from("alice", 2), { web: { 1: old("changed") } }));
    await put("signIns/alice", { web: { 1: old("a"), 2: old("b") }, app: { 3: old("c") }, out: [] }); // from before the limit was one
    await assertSucceeds(opens(from("alice", 2)));
    await assertFails(opens(from("alice", 4)));
    await assertSucceeds(save(from("alice", 2), { web: { 2: now("b") } })); // the first to open the site keeps the place
    await assertFails(opens(from("alice", 1)));
    await assertSucceeds(save(from("alice", 2), {})); // logging out frees it
    await put("signIns/alice", { web: { 1: old("a"), 2: old("b") }, app: {}, out: [] });

    for (const db of [as.bob(), as.teacher(), mentor(), as.anon()]) await assertFails(getDoc(doc(db, "signIns/alice")));
    await assertSucceeds(getDoc(doc(as.admin(), "signIns/alice")));
    await assertFails(save(as.admin(), { web: { 1: old("a"), 2: old("b"), 9: old("z") } }));
    await assertFails(save(as.teacher(), { web: { 1: old("a") }, out: ["2"] }));
    await assertSucceeds(save(as.admin(), { web: { 1: old("a") }, out: ["2"] }));
    await assertFails(opens(from("alice", 2)));
    await assertFails(save(from("alice", 2), { web: { 2: now("b") }, out: ["2"] })); // ended: it can't come back
    await assertFails(save(from("alice", 4), { web: { 4: now("b") } })); // nor clear that list
    await assertFails(save(from("alice", 4), { web: { 4: now("b") }, out: ["2"] })); // another device's place needs a move
    await assertFails(save(from("alice", 4), { out: ["2"] })); // nor throwing the other one out first
    await assertSucceeds(save(from("alice", 4), { web: { 4: now("a") }, out: ["2"] })); // the same browser again is fine
    await assertFails(deleteDoc(doc(from("alice", 4), "signIns/alice")));
  });
  test("moving the account to another device: twice in seven days", async () => {
    const from = (at) => env.authenticatedContext("alice", { auth_time: at }).firestore();
    const ago = (d) => Timestamp.fromMillis(Date.now() - d * DAY);
    const at = (id) => ({ id, name: "Chrome", seen: ago(1) });
    const move = (sid, prev, over) => setDoc(doc(from(sid), "signIns/alice"), { web: { [sid]: { id: `d${sid}`, name: "Chrome", seen: serverTimestamp() } }, app: {}, out: [], moves: { last: serverTimestamp(), prev }, ...over });
    const has = (moves) => put("signIns/alice", { web: { 1: at("a") }, app: {}, out: [], ...(moves && { moves }) });
    await has();
    await assertFails(move(2, ago(9))); // the times must be true
    await assertFails(move(2, null, { web: { 1: at("a"), 2: { id: "d2", name: "Chrome", seen: serverTimestamp() } } })); // still one at a time
    await assertSucceeds(move(2, null));
    await assertFails(getDoc(doc(from(1), "tasks/t1")));
    await assertSucceeds(getDoc(doc(from(2), "tasks/t1")));
    const last = ago(2);
    await has({ last, prev: ago(5) });
    await assertFails(move(3, last)); // the third in a week
    await assertFails(move(3, last, { moves: { last: null, prev: null } }));
    await has({ last, prev: ago(8) });
    await assertSucceeds(move(3, last));
  });
  test("WhatsApp: the student, admins and that student's mentor", async () => {
    await assertSucceeds(setDoc(doc(as.alice(), "contacts/alice"), { whatsapp: "+201001234560", updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as.alice(), "contacts/alice"), { whatsapp: "javascript:x", updatedAt: serverTimestamp() }));
    await assertSucceeds(getDoc(doc(mentor(), "contacts/alice")));
    await assertSucceeds(getDoc(doc(as.admin(), "contacts/alice")));
    await assertFails(getDoc(doc(mentor(), "contacts/bob")));
    for (const db of [mentor("mentor2"), as.teacher(), as.bob()]) await assertFails(getDoc(doc(db, "contacts/alice")));
  });
  test("a mentor sees only their own students, drafts included", async () => {
    await put("courseScores/arduino_alice", { ...scores(), updatedAt: Timestamp.now() });
    const of = (db, name, uid, ...more) => getDocs(query(collection(db, name), where("courseId", "==", "arduino"), where("uid", "==", uid), ...more));
    const pub = where("published", "==", true);
    for (const name of ["attendance", "attendanceMarks", "progress", "enrollments"]) await assertSucceeds(of(mentor(), name, "alice"));
    await assertSucceeds(of(mentor(), "grades", "alice", pub));
    await assertSucceeds(of(mentor(), "courseScores", "alice", pub));
    await assertSucceeds(getDoc(doc(mentor(), "users/alice")));
    await assertFails(of(mentor(), "attendance", "bob"));
    await assertFails(getDoc(doc(mentor(), "users/bob")));
    await assertSucceeds(getDoc(doc(mentor(), "grades/t1_alice"))); // a draft: mentors correct their students' work
    await assertFails(getDoc(doc(mentor("mentor2"), "grades/t1_alice")));
    await assertSucceeds(getDoc(doc(mentor(), "courseScores/arduino_alice")));
    await assertFails(getDoc(doc(mentor("mentor2"), "courseScores/arduino_alice")));
    await assertFails(getDocs(query(collection(mentor(), "attendance"), where("courseId", "==", "arduino"))));
    await assertFails(of(mentor("mentor2"), "attendance", "alice"));
    await assertSucceeds(getDocs(query(collection(mentor(), "mentoring"), where("mentorUids", "array-contains", "mentor1"))));
    await assertFails(getDocs(collection(mentor(), "mentoring")));
  });
  test("a mentor corrects their own students' attendance and draft scores, and nothing else", async () => {
    await assertSucceeds(setDoc(doc(mentor(), "attendanceMarks/s1_alice"), mark({ updatedBy: "mentor1" })));
    await assertFails(setDoc(doc(mentor("mentor2"), "attendanceMarks/s1_alice"), mark({ updatedBy: "mentor2" })));
    await assertSucceeds(setDoc(doc(mentor(), "courseScores/arduino_alice"), scores({ updatedBy: "mentor1", published: false })));
    await assertFails(setDoc(doc(mentor("mentor2"), "courseScores/arduino_alice"), scores({ updatedBy: "mentor2", published: false })));
    await assertFails(setDoc(doc(mentor(), "courseScores/arduino_alice"), scores({ updatedBy: "mentor1", published: true })));
    await assertFails(setDoc(doc(mentor(), "mentoring/alice"), assign("mentor1")));
    await assertFails(updateDoc(doc(mentor(), "grades/t2_alice"), { score: 20 }));
  });
  test("a mentor who loses the role loses the students", async () => {
    await put("roles/mentor1", { role: "student", disabled: false });
    await assertFails(getDoc(doc(mentor(), "contacts/alice")));
    await put("roles/mentor1", { role: "mentor", disabled: true });
    await assertFails(getDoc(doc(mentor(), "contacts/alice")));
  });
  test("only an admin or the course's instructor chooses the mentor", async () => {
    await assertSucceeds(setDoc(doc(as.teacher(), "mentoring/alice"), assign("teacher1", { mentors: { arduino: "mentor2" }, mentorUids: ["mentor2"] })));
    await assertSucceeds(setDoc(doc(as.admin(), "mentoring/alice"), assign("admin1", { mentors: {}, mentorUids: [] })));
    await assertSucceeds(setDoc(doc(as.teacher(), "mentoring/carol"), assign("teacher1")));
    await assertFails(setDoc(doc(as.teacher2(), "mentoring/alice"), assign("teacher2")));
    await assertFails(setDoc(doc(as.alice(), "mentoring/alice"), assign("alice")));
    // Not a mentor, not enrolled, a hidden extra reader, or another course changed on the side.
    await assertFails(setDoc(doc(as.teacher(), "mentoring/alice"), assign("teacher1", { mentors: { arduino: "bob" }, mentorUids: ["bob"] })));
    await assertFails(setDoc(doc(as.teacher(), "mentoring/bob"), assign("teacher1")));
    await assertFails(setDoc(doc(as.teacher(), "mentoring/alice"), assign("teacher1", { mentorUids: ["mentor1", "bob"] })));
    await assertFails(setDoc(doc(as.teacher(), "mentoring/alice"), assign("teacher1", { mentors: { arduino: "mentor1", hidden: "mentor2" }, mentorUids: ["mentor1", "mentor2"] })));
  });
  test("instructors can list mentors but no other roles", async () => {
    await assertSucceeds(getDocs(query(collection(as.teacher(), "roles"), where("role", "==", "mentor"))));
    await assertFails(getDocs(query(collection(as.teacher(), "roles"), where("role", "==", "instructor"))));
    await assertFails(getDocs(query(collection(as.alice(), "roles"), where("role", "==", "mentor"))));
  });
  test("attendance marks: course staff only, for a real session and student", async () => {
    await assertSucceeds(setDoc(doc(as.teacher(), "attendanceMarks/s1_alice"), mark()));
    await assertSucceeds(getDoc(doc(as.alice(), "attendanceMarks/s1_alice")));
    await assertFails(getDoc(doc(as.bob(), "attendanceMarks/s1_alice")));
    await assertFails(setDoc(doc(as.alice(), "attendanceMarks/s1_alice"), mark({ updatedBy: "alice" })));
    await assertFails(setDoc(doc(as.teacher2(), "attendanceMarks/s1_alice"), mark({ updatedBy: "teacher2" })));
    await assertFails(setDoc(doc(as.teacher(), "attendanceMarks/s1_bob"), mark({ uid: "bob" })));
    await assertFails(setDoc(doc(as.teacher(), "attendanceMarks/other_alice"), mark({ sessionId: "other" })));
    await assertFails(deleteDoc(doc(as.alice(), "attendanceMarks/s1_alice")));
    await assertSucceeds(deleteDoc(doc(as.teacher(), "attendanceMarks/s1_alice")));
  });
  test("course scores: hidden until published, never written by a student", async () => {
    await assertSucceeds(setDoc(doc(as.teacher(), "courseScores/arduino_alice"), scores()));
    await assertFails(getDoc(doc(as.alice(), "courseScores/arduino_alice")));
    await assertFails(setDoc(doc(as.alice(), "courseScores/arduino_alice"), scores({ updatedBy: "alice", published: true })));
    await assertFails(setDoc(doc(as.teacher2(), "courseScores/arduino_alice"), scores({ updatedBy: "teacher2" })));
    await assertFails(setDoc(doc(as.teacher(), "courseScores/arduino_alice"), scores({ quizzes: [20, "x"] })));
    await assertFails(setDoc(doc(as.teacher(), "courseScores/arduino_alice"), scores({ project: -1 })));
    await assertSucceeds(setDoc(doc(as.teacher(), "courseScores/arduino_alice"), scores({ published: true })));
    await assertSucceeds(getDoc(doc(as.alice(), "courseScores/arduino_alice")));
    await assertFails(getDoc(doc(as.bob(), "courseScores/arduino_alice")));
  });
  test("a bonus can't pass the task's own bonus", async () => {
    await put("tasks/t3", { courseId: "arduino", title: "Extra", description: "", dueAt: future(), maxScore: 10, bonus: 5, links: [] });
    const grade = (bonus, taskId = "t3") => ({
      uid: "alice", taskId, courseId: "arduino", score: 10, maxScore: 10, bonus, published: true, gradedBy: "teacher1", source: "instructor", updatedAt: serverTimestamp(),
    });
    await assertSucceeds(setDoc(doc(as.teacher(), "grades/t3_alice"), grade(5)));
    await assertFails(setDoc(doc(as.teacher(), "grades/t3_alice"), grade(6)));
    await assertFails(setDoc(doc(as.teacher(), "grades/t1_alice"), grade(1, "t1")));
  });
  test("the instructor can change their course's scoring; others can't", async () => {
    await assertSucceeds(updateDoc(doc(as.teacher(), "courses/arduino"), { scoring: { sessionPoints: 5 } }));
    await assertFails(updateDoc(doc(as.teacher2(), "courses/arduino"), { scoring: { sessionPoints: 5 } }));
    await assertFails(updateDoc(doc(as.alice(), "courses/arduino"), { scoring: { sessionPoints: 5 } }));
    await assertFails(updateDoc(doc(as.teacher(), "courses/arduino"), { scoring: "x" }));
  });
});
