import { useEffect, useState } from "react";

/**
 * Bridge exposed by the EGY STEM Desktop Player (desktop/preload.js). null in a normal browser.
 *   { isDesktop, version, deviceId, onRecorder(cb) -> unsubscribe }
 */
export const desktop = typeof window !== "undefined" && window.egyDesktop?.isDesktop ? window.egyDesktop : null;

/** Opens a session in the installed Windows player (the app registers the egystem:// link type). */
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
