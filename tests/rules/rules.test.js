// Firestore rules tests (emulator). Run: npm run test:rules
// Proves: students can't change role/grades/points/achievements/enrollments, grades are hidden
// until published, AI suggestions can't be created or published by clients, secrets are unreadable.
import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, test } from "node:test";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import {
  Timestamp, addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, setLogLevel, updateDoc, where, writeBatch,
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
      set("userStats/alice", { points: 10 }),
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
      name: "M", locale: "en", ageGroup: "18+", leaderboardOptIn: false, createdAt: serverTimestamp(),
    }));
  });
  test("cannot edit someone else's profile", async () => {
    await assertFails(updateDoc(doc(as.bob(), "users/alice"), { name: "hacked" }));
  });
  test("cannot write own points in userStats", async () => {
    await assertFails(setDoc(doc(as.alice(), "userStats/alice"), { points: 1e6 }));
  });
  test("cannot award self an achievement", async () => {
    await assertFails(setDoc(doc(as.alice(), "userAchievements/alice_first_submission"), { uid: "alice", achievementId: "first_submission" }));
  });
});

describe("enrollments are server-controlled", () => {
  test("student cannot create own enrollment", async () => {
    await assertFails(setDoc(doc(as.bob(), "enrollments/bob_arduino"), { uid: "bob", courseId: "arduino", active: true }));
  });
  test("student cannot re-activate or extend own enrollment", async () => {
    await assertFails(updateDoc(doc(as.carol(), "enrollments/carol_arduino"), { expiresAt: future() }));
  });
  test("even an admin client cannot write enrollments directly (Cloud Function only)", async () => {
    await assertFails(setDoc(doc(as.admin(), "enrollments/bob_arduino"), { uid: "bob", courseId: "arduino", active: true }));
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
    await assertSucceeds(setDoc(doc(as.bob(), "enrollmentRequests/bob_arduino"), { uid: "bob", courseId: "arduino", createdAt: serverTimestamp() }));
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
  test("no client can create a suggestion (server only)", async () => {
    await assertFails(setDoc(doc(as.teacher(), "aiSuggestions/s2"), { courseId: "arduino", status: "pending" }));
    await assertFails(setDoc(doc(as.alice(), "aiSuggestions/s2"), { courseId: "arduino", status: "pending" }));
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
  test("follow-up stats: own row only; a missing row reads as empty", async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), "courseStudentStats/alice_arduino"), { uid: "alice", courseId: "arduino", atRisk: false }));
    await assertSucceeds(getDoc(doc(as.alice(), "courseStudentStats/alice_arduino")));
    await assertFails(getDoc(doc(as.bob(), "courseStudentStats/alice_arduino")));
    await assertSucceeds(getDoc(doc(as.bob(), "courseStudentStats/bob_arduino")));
    await assertFails(getDocs(query(collection(as.bob(), "courseStudentStats"), where("courseId", "==", "arduino"))));
    await assertSucceeds(getDocs(query(collection(as.teacher(), "courseStudentStats"), where("courseId", "==", "arduino"))));
    await assertFails(setDoc(doc(as.alice(), "courseStudentStats/alice_arduino"), { uid: "alice", courseId: "arduino", atRisk: false }));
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