import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../firebase/config";

/** Emails a link to /reset-password. Says nothing about whether the address has an account; throws only what the visitor can act on. */
export async function requestPasswordLink(email, locale) {
  auth.languageCode = locale;
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (err) {
    if (["auth/network-request-failed", "auth/too-many-requests", "auth/invalid-email"].includes(err.code)) throw err;
  }
}
