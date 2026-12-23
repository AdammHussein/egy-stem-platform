import { useSyncExternalStore } from "react";

// Which robot keeps the student company: Zaki, or Farida with her pink theme. Kept on this device so the page
// opens in the right colours (index.html reads it too), and in the profile so it follows the student.
export const BUDDIES = ["zaki", "farida"];
const subs = new Set();
const read = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
let state = { buddy: read("buddy") === "farida" ? "farida" : "zaki", pink: read("pink") !== "0", look: read("look") || "" };

function update(next) {
  state = { ...state, ...next };
  try {
    localStorage.setItem("buddy", state.buddy);
    localStorage.setItem("pink", state.pink ? "1" : "0");
    if (state.look) localStorage.setItem("look", state.look);
  } catch {
    /* private mode */
  }
  document.documentElement.toggleAttribute("data-pink", state.buddy === "farida" && state.pink);
  subs.forEach((fn) => fn());
}

export function setBuddy(buddy) {
  const next = buddy === "farida" ? "farida" : "zaki";
  if (next !== state.buddy) update({ buddy: next });
}
export const setPink = (pink) => update({ pink });
/** Farida's hair or scarf and its colour, such as "hijab-navy". Kept on this device only, like the outfits. */
export const setLook = (look) => update({ look });

const subscribe = (fn) => {
  subs.add(fn);
  return () => subs.delete(fn);
};
/** { buddy, pink, look } */
export const useBuddy = () => useSyncExternalStore(subscribe, () => state, () => state);
