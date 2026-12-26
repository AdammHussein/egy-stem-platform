import { auth } from "../firebase/config";
import { RESET_EMAIL, RESET_PAGE } from "./emailTemplates";

/** On the test copy nothing is ever emailed; sending is only acted out. */
export const DEMO_MAIL = import.meta.env.VITE_USE_EMULATORS === "true";

/** The version mail/Code.gs answers with. Drawn certificates need 2, those whose picture is a link need 3, and the password email needs 4. */
const SCRIPT = 4;
/** Apps Script takes about 50 MB in one request. */
const MAX_REQUEST = 20_000_000;

/** mail/Code.gs ready to paste: this project, and the password email's own words and look. */
export const fillMailScript = (code, project) =>
  Object.entries({ PROJECT_ID: project, RESET_PAGE, RESET_SUBJECT: RESET_EMAIL.subject, RESET_HTML: RESET_EMAIL.body })
    .reduce((s, [k, v]) => s.replace(`'__${k}__'`, () => JSON.stringify(v)), code);

async function call(url, messages, check) {
  if (DEMO_MAIL) {
    await new Promise((r) => setTimeout(r, 300));
    return { ok: true, results: messages.map(() => "sent"), left: 100, from: "demo", version: SCRIPT, reset: true };
  }
  // text/plain keeps this a simple request: Apps Script can't answer a CORS preflight.
  const res = await fetch(url, { method: "POST", body: JSON.stringify({ idToken: await auth.currentUser.getIdToken(), messages, check }) });
  return res.json();
}

/** Checks the script answers, without sending anything: { ok, left, from, reset: can it send the password email }. */
export const checkMailer = (url) => call(url, [], true);

/** Sends one email each, up to ten at a time. A message may have `attach`, which gets its certificate just before it goes, and `needs`, the script version for that. onResult(index, "sent" | "failed" | "quota" | "bad-address") as they go. */
export async function sendEmails(url, messages, onResult) {
  if (messages.some((m) => m.attach)) {
    const script = await checkMailer(url);
    if (!script.ok) throw new Error(script.error);
    if (!(script.version >= Math.max(...messages.map((m) => (m.attach ? m.needs || 2 : 0))))) throw new Error("old-script");
  }
  let left = null;
  for (let i = 0, next; i < messages.length; i = next) {
    const part = [];
    let size = 0;
    for (next = i; next < messages.length && part.length < 10 && size < MAX_REQUEST; next++) {
      const { attach, needs: _, ...m } = messages[next];
      if (attach) m.certificate = await attach();
      size += (m.certificate?.pdf?.length || 0) + (m.certificate?.jpeg?.length || 0);
      part.push(m);
    }
    const reply = await call(url, part);
    if (!reply.ok) throw new Error(reply.error);
    left = reply.left;
    part.forEach((_, k) => onResult(i + k, reply.results[k] || "failed"));
    if (reply.results.includes("quota")) {
      for (let k = next; k < messages.length; k++) onResult(k, "quota");
      break;
    }
  }
  return left;
}
