import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase/config";
import { cairoDay } from "../../../shared/logic/badges.js";

let lastTouch = 0;

/** Records that the student learned today (streaks, "last active"). At most once every 30 minutes. */
export async function touchActivity(uid) {
  if (!uid || Date.now() - lastTouch < 30 * 60_000) return;
  lastTouch = Date.now();
  try {
    const ref = doc(db, "activity", uid);
    const snap = await getDoc(ref);
    const days = snap.data()?.days || [];
    const today = cairoDay();
    await setDoc(ref, { days: days.includes(today) || days.length >= 400 ? days : [...days, today], lastAt: serverTimestamp() });
  } catch {
    lastTouch = 0; // offline: try again on the next action
  }
}
