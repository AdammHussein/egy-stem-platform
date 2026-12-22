// Makes one existing account an admin (one-time bootstrap; afterwards admins grant roles from Admin > Users).
//
//   node scripts/make-admin.mjs you@example.com --project egy-stem
//
// Needs Google credentials for the project, e.g. a service-account key file pointed to by
// GOOGLE_APPLICATION_CREDENTIALS (keep it out of the repo) or `gcloud auth application-default login`.
// With FIREBASE_AUTH_EMULATOR_HOST set it works on the emulators instead.
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const args = process.argv.slice(2);
const email = args.find((a) => a.includes("@"));
const pi = args.indexOf("--project");
const projectId = pi >= 0 ? args[pi + 1] : process.env.GCLOUD_PROJECT;

if (!email || !projectId) {
  console.error("Usage: node scripts/make-admin.mjs <email> --project <firebase-project-id>");
  process.exit(1);
}

initializeApp({ projectId });
const user = await getAuth().getUserByEmail(email).catch(() => null);
if (!user) {
  console.error(`No account with ${email}. Sign up on the site first, then run this again.`);
  process.exit(1);
}
await getAuth().setCustomUserClaims(user.uid, { ...(user.customClaims || {}), role: "admin" });
const db = getFirestore();
await db.doc(`users/${user.uid}`).set({ role: "admin" }, { merge: true });
// A roles/{uid} document wins over the claim, so an existing one must say admin too.
if ((await db.doc(`roles/${user.uid}`).get()).exists) {
  await db.doc(`roles/${user.uid}`).set({ role: "admin", disabled: false }, { merge: true });
}
console.log(`${email} is now an admin. Sign out and back in to pick up the new role.`);
