import { useEffect, useState } from "react";

/**
 * Bridge exposed by the EGY STEM Desktop Player (desktop/preload.js). null in a normal browser.
 *   { isDesktop, version, deviceId, onRecorder(cb) -> unsubscribe }
 */
export const desktop = typeof window !== "undefined" && window.egyDesktop?.isDesktop ? window.egyDesktop : null;

/** "app": inside our Android app (mobile/). Otherwise which device this browser runs on. */
export function deviceKind(ua, touchPoints = 0) {
  if (/EGYSTEMApp\//.test(ua)) return "app";
  if (/Android/.test(ua)) return "android";
  // iPads say they are Macs, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return "ios";
  return "computer";
}
export const device = typeof navigator === "undefined" ? "computer" : deviceKind(navigator.userAgent, navigator.maxTouchPoints);

/** True where recordings may play: a window the system keeps out of screenshots and screen recordings. */
export const protectedApp = Boolean(desktop) || device === "app";

/** Opens a session in the installed player or Android app (both register the egystem:// link type). */
export const playerLink = (sessionId) => `egystem://watch/${sessionId}`;

/** Asks Windows to open the session in the player. Does nothing elsewhere, or inside the player. */
export function openInPlayer(sessionId) {
  if (!desktop && /Windows NT/.test(navigator.userAgent)) window.location.assign(playerLink(sessionId));
}

/** Names of screen-recording programs the Desktop Player sees running ([] when none, or in a browser). */
export function useRecorderGuard() {
  const [names, setNames] = useState([]);
  useEffect(() => {
    if (!desktop?.onRecorder) return undefined;
    return desktop.onRecorder((list) => setNames(Array.isArray(list) ? list : []));
  }, []);
  return names;
}
