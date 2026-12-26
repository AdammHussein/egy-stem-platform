import { sendPasswordResetEmail } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { DEMO_MAIL } from "./mailer";

/** Our Gmail script sends the email in our own design. False when it isn't set up, or can't send this one. */
async function throughOurMail(email, lang) {
  if (DEMO_MAIL) return false;
  try {
    const url = (await getDoc(doc(db, "publicSettings", "passwordMail"))).data()?.url;
    if (!url) return false;
    const res = await fetch(url, { method: "POST", body: JSON.stringify({ reset: { email, lang } }), signal: AbortSignal.timeout(20_000) });
    return (await res.json()).ok === true;
  } catch {
    return false;
  }
}

/** Emails a link to choose a new password: in our design when possible, otherwise Firebase's own plain email. */
export async function sendPasswordLinkTo(address, locale) {
  const email = address.trim();
  if (await throughOurMail(email, locale)) return;
  auth.languageCode = locale;
  await sendPasswordResetEmail(auth, email);
}

/** The visitor's own request. Says nothing about whether the address has an account; throws only what they can act on. */
export async function requestPasswordLink(email, locale) {
  try {
    await sendPasswordLinkTo(email, locale);
  } catch (err) {
    if (["auth/network-request-failed", "auth/too-many-requests", "auth/invalid-email"].includes(err.code)) throw err;
  }
}
