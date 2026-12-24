import { signOut } from "firebase/auth";
import { AI_URL, auth } from "../firebase/config";

const post = async (path, body, headers = {}) => {
  const r = await fetch(`${AI_URL}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`handoff HTTP ${r.status}`);
  return r.json();
};

/** Website: a one-time code (one minute) that signs the Windows player in as this browser. */
export async function handoffCode() {
  const user = auth.currentUser;
  const token = await user.getIdToken();
  return (await post("/handoff", { session: user.toJSON() }, { Authorization: `Bearer ${token}` })).code;
}

/** "lecture--code", as the link carries it: { sessionId, code? }. */
export function splitHandoff(id) {
  const m = /^(.+)--([0-9a-f]{32})$/.exec(id || "");
  return m ? { sessionId: m[1], code: m[2] } : { sessionId: id };
}

/**
 * Player, before anything else loads: takes over the sign-in the website left, then opens the lecture.
 * Returns true when the page is about to reload. If the code is no longer good, the sign-in from last time is used.
 */
export async function takeHandoff() {
  const m = /^(.*\/player\/)([^/]+)\/?$/.exec(window.location.pathname);
  const { sessionId, code } = splitHandoff(m?.[2]);
  if (!code) return false;
  try {
    const { session } = await post("/claim", { code });
    await auth.authStateReady();
    if (auth.currentUser) await signOut(auth);
    // Firebase looks for a saved sign-in here when a page starts, and moves it to its own database.
    localStorage.setItem(`firebase:authUser:${auth.app.options.apiKey}:${auth.app.name}`, JSON.stringify(session));
  } catch (err) {
    console.warn("handoff failed", err?.message);
  }
  window.location.replace(m[1] + sessionId);
  return true;
}
