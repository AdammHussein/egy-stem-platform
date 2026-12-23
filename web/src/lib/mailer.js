import { auth } from "../firebase/config";

/** On the test copy nothing is ever emailed; sending is only acted out. */
export const DEMO_MAIL = import.meta.env.VITE_USE_EMULATORS === "true";

async function call(url, messages) {
  if (DEMO_MAIL) {
    await new Promise((r) => setTimeout(r, 300));
    return { ok: true, results: messages.map(() => "sent"), left: 100, from: "demo" };
  }
  // text/plain keeps this a simple request: Apps Script can't answer a CORS preflight.
  const res = await fetch(url, { method: "POST", body: JSON.stringify({ idToken: await auth.currentUser.getIdToken(), messages }) });
  return res.json();
}

/** Checks the script answers, without sending anything: { ok, left, from }. */
export const checkMailer = (url) => call(url, []);

/** Sends one email each, ten at a time. onResult(index, "sent" | "failed" | "quota" | "bad-address") as they go. */
export async function sendEmails(url, messages, onResult) {
  let left = null;
  for (let i = 0; i < messages.length; i += 10) {
    const part = messages.slice(i, i + 10);
    const reply = await call(url, part);
    if (!reply.ok) throw new Error(reply.error);
    left = reply.left;
    part.forEach((_, k) => onResult(i + k, reply.results[k] || "failed"));
    if (reply.results.includes("quota")) {
      for (let k = i + 10; k < messages.length; k++) onResult(k, "quota");
      break;
    }
  }
  return left;
}
