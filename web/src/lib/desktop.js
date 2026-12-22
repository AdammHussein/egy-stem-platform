import { useEffect, useState } from "react";

/**
 * Bridge exposed by the EGY STEM Desktop Player (desktop/preload.cjs). null in a normal browser.
 *   { isDesktop, version, deviceId, onRecorder(cb) -> unsubscribe }
 */
export const desktop = typeof window !== "undefined" && window.egyDesktop?.isDesktop ? window.egyDesktop : null;

/** Names of screen-recording programs the Desktop Player sees running ([] when none, or in a browser). */
export function useRecorderGuard() {
  const [names, setNames] = useState([]);
  useEffect(() => {
    if (!desktop?.onRecorder) return undefined;
    return desktop.onRecorder((list) => setNames(Array.isArray(list) ? list : []));
  }, []);
  return names;
}
