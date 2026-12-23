#!/usr/bin/env node
// Seeds the LOCAL EMULATORS with demo data so every role can be tried end to end.
//   Terminal 1:  npm run emulators
//   Terminal 2:  npm run seed
// Refuses to run against a real project.
//
// Demo sign-ins (emulator only, not real accounts; all use the password below):
//   admin@egystem.test       admin
//   teacher@egystem.test     instructor of both demo courses
//   student@egystem.test     enrolled in "arduino-kids" (aged 8-12, consent approved)
//   mentor@egystem.test      mentor of student@ in "arduino-kids"
//   student3@egystem.test    enrolled in "arduino-kids", no mentor
//   student2@egystem.test    not enrolled (use it to test the 403 / request-to-join flow)
const DEMO_PASSWORD = "egystem-demo-123";

const PROJECT = "demo-egy-stem";
process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";
process.env.GCLOUD_PROJECT = PROJECT;
const local = (h) => /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(h);
if (!local(process.env.FIRESTORE_EMULATOR_HOST) || !local(process.env.FIREBASE_AUTH_EMULATOR_HOST)) {
  console.error("seed.mjs only runs against local emulators.");
  process.exit(1);
}

const { default: admin } = await import("firebase-admin");
admin.initializeApp({ projectId: PROJECT });
const db = admin.firestore();
const { Timestamp } = admin.firestore;

const days = (n) => Timestamp.fromMillis(Date.now() + n * 86_400_000);

async function user(key, name, { role, ageGroup = "18+", locale = "ar" } = {}) {
  const email = `${key}@egystem.test`;
  let u;
  try {
    u = await admin.auth().getUserByEmail(email);
  } catch {
    u = await admin.auth().createUser({ email, password: DEMO_PASSWORD, displayName: name, emailVerified: true });
  }
  // Like production: the first admin has a claim, everyone else gets a roles/{uid} doc from the admin.
  await admin.auth().setCustomUserClaims(u.uid, role === "admin" ? { role } : null);
  if (role && role !== "admin") await db.doc(`roles/${u.uid}`).set({ role, disabled: false, updatedAt: Timestamp.now(), updatedBy: "seed" });
  await db.doc(`users/${u.uid}`).set(
    { name, locale, ageGroup, leaderboardOptIn: false, createdAt: Timestamp.now(), ...(role === "admin" ? { role } : {}) },
    { merge: true }
  );
  return u.uid;
}

const adminUid = await user("admin", "EGY STEM Admin", { role: "admin", locale: "en" });
const teacher = await user("teacher", "Mr. Karim", { role: "instructor" });
const student = await user("student", "Mariam", { ageGroup: "8-12" });
const student2 = await user("student2", "Youssef", { ageGroup: "13-17" });

const mentor = await user("mentor", "Ms. Hana", { role: "mentor" });
const student3 = await user("student3", "Omar", { ageGroup: "13-17" });

await db.doc(`consents/${student}`).set({
  parentName: "Demo Parent", parentPhone: "+20 100 000 0000", relation: "mother", agreed: true,
  status: "verified", createdAt: Timestamp.now(), reviewedBy: adminUid,
});

const courses = [
  {
    id: "arduino-kids", order: 1, track: "kids", ageGroup: "8-12",
    title: { en: "Arduino for Young Innovators", ar: "أردوينو للمبتكرين الصغار" },
    description: { en: "Build circuits and program them: LEDs, buttons, buzzers and sensors.", ar: "ابني دوائر وبرمجها: ليدات وأزرار وبازر وحساسات." },
    sessions: ["Meet the Arduino", "Blink an LED", "Buttons and inputs", "Sound with a buzzer", "Light sensor", "Traffic light project", "Servo motors", "Final project"],
  },
  {
    id: "robotics-l1", order: 2, track: "stem", ageGroup: "13-17",
    title: { en: "Robotics & Programming, Level 1", ar: "الروبوتات والبرمجة - المستوى الأول" },
    description: { en: "For STEM school students: C++ on Arduino, motors, sensors and a line-follower robot.", ar: "لطلاب مدارس STEM: سي++ على الأردوينو، موتورات، حساسات وروبوت تتبع الخط." },
    sessions: ["Tools and safety", "C++ basics", "Digital and analog I/O", "Motor drivers", "Ultrasonic sensor", "IR sensors", "Line follower", "Competition day"],
  },
];

const batch = db.batch();
for (const c of courses) {
  batch.set(db.doc(`courses/${c.id}`), {
    title: c.title, description: c.description, track: c.track, ageGroup: c.ageGroup,
    order: c.order, published: true, instructorIds: [teacher], sessionCount: c.sessions.length,
  });
  c.sessions.forEach((title, i) => {
    batch.set(db.doc(`sessions/${c.id}-s${i + 1}`), {
      courseId: c.id, order: i + 1, title, description: "", durationMin: 120, videoId: null,
    });
  });
  batch.set(db.doc(`tasks/${c.id}-t1`), {
    courseId: c.id, sessionId: `${c.id}-s2`, title: "Share your first circuit",
    description: "Build the circuit from session 2 and share a link to a photo or a Tinkercad design.",
    dueAt: days(7), maxScore: 10, links: ["https://www.tinkercad.com/circuits"],
    rubric: "Circuit works (5). Explains what each part does (3). Neat wiring (2).",
  });
  batch.set(db.doc(`tasks/${c.id}-t0`), {
    courseId: c.id, sessionId: `${c.id}-s1`, title: "What do you want to build?",
    description: "Write two or three sentences about a project you'd like to build by the end of the course.",
    dueAt: days(-2), maxScore: 5, links: [],
  });
  batch.set(db.doc(`courseMaterials/${c.id}-m1`), {
    courseId: c.id, title: "Session 1 notes",
    text: "An Arduino is a small computer board. You write a program (a sketch) on your laptop and upload it with a USB cable. setup() runs once, loop() runs again and again. pinMode sets a pin as INPUT or OUTPUT. digitalWrite turns a pin HIGH (on) or LOW (off). delay(1000) waits one second.",
    createdBy: teacher, createdAt: Timestamp.now(),
  });
}
batch.set(db.doc(`enrollments/${student}_arduino-kids`), {
  uid: student, courseId: "arduino-kids", active: true, expiresAt: days(90),
  note: "seed", updatedBy: adminUid, createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
});
batch.set(db.doc("announcements/welcome"), {
  courseId: null, title: "أهلا بيكم في منصة EGY STEM", body: "Welcome! Sessions, tasks and grades are all here.",
  createdBy: adminUid, createdAt: Timestamp.now(),
});
await batch.commit();

// Live classes: session 3 starts in 5 minutes (Google Meet demo link), session 4 is tomorrow.
await db.doc("sessions/arduino-kids-s3").set({ liveAt: Timestamp.fromMillis(Date.now() + 5 * 60_000), liveDurationMin: 90 }, { merge: true });
await db.doc("liveLinks/arduino-kids-s3").set({
  courseId: "arduino-kids", provider: "meet", url: "https://meet.google.com/abc-defg-hij", youtubeId: null, updatedAt: Timestamp.now(),
});
await db.doc("sessions/arduino-kids-s4").set({ liveAt: days(1), liveDurationMin: 90 }, { merge: true });

// Sessions 1 and 2 were live last week. Mariam attended the first and joined part of the second; Omar missed both.
await db.doc(`enrollments/${student3}_arduino-kids`).set({
  uid: student3, courseId: "arduino-kids", active: true, expiresAt: null, updatedBy: adminUid, createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
});
for (const [n, minutes] of [[1, 85], [2, 20]]) {
  const sessionId = `arduino-kids-s${n}`;
  await db.doc(`sessions/${sessionId}`).set({ liveAt: days(-10 + n * 2), liveDurationMin: 90 }, { merge: true });
  await db.doc(`attendance/${sessionId}_${student}`).set({
    uid: student, sessionId, courseId: "arduino-kids", minutes, firstSeen: days(-10 + n * 2), lastSeen: days(-10 + n * 2),
  });
}
await db.doc(`mentoring/${student}`).set({ mentors: { "arduino-kids": mentor }, mentorUids: [mentor], courseId: "arduino-kids", updatedAt: Timestamp.now(), updatedBy: adminUid });
await db.doc(`studentInfo/${student}`).set({
  nameAr: "مريم أحمد علي", nameEn: "Mariam Ahmed Ali", email: "mariam@example.com", governorate: "Giza", school: "Demo Language School", gradeLevel: "Grade 5",
  parentName: "Demo Parent", parentPhone: "+201000000000", relation: "mother", updatedAt: Timestamp.now(),
});
await db.doc(`contacts/${student}`).set({ whatsapp: "+201000000001", updatedAt: Timestamp.now() });
await db.doc(`studentInfo/${student3}`).set({
  nameAr: "عمر خالد", nameEn: "Omar Khaled", email: "omar@example.com", governorate: "Giza", school: "October STEM School", gradeLevel: "Grade 10",
  parentName: "خالد", parentPhone: "+201000000004", relation: "father", updatedAt: Timestamp.now(),
});
await db.doc(`contacts/${student3}`).set({ whatsapp: "+201000000003", updatedAt: Timestamp.now() });
// The admin's page gives student IDs and copies the numbers by itself the first time it is opened.
await db.doc(`enrollmentRequests/${student2}_robotics-l1`).set({ uid: student2, courseId: "robotics-l1", note: null, createdAt: Timestamp.now() });
await db.doc(`roles/${mentor}`).set({ phone: "+201000000008", hours: { days: [6, 7, 1, 2, 3], from: 960, to: 1200, lock: false } }, { merge: true });
await db.doc(`roles/${teacher}`).set({ phone: "+201000000009" }, { merge: true });

console.log("Seeded the emulators: 6 users, 2 courses x 8 sessions, 4 tasks, 2 enrollments.");
console.log("Sign-ins are listed at the top of scripts/seed.mjs. Videos: run video/encode.mjs with --register.");
process.exit(0);
