import { useEffect, useRef, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase/config";
import { joinThisDevice } from "../firebase/api";
import { desktop, protectedApp } from "../lib/desktop";
import { getDeviceId } from "../lib/data";
import { deviceName, isListed, joinDevices, listDevices, nextMove } from "../../../shared/logic/devices.js";

const LEAVING = "signedOutSid";

/** Remembered in this browser, so another open tab doesn't sign the device back in while it is logging out. */
export const markLeaving = (sid) => { try { localStorage.setItem(LEAVING, sid); } catch { /* storage blocked */ } };
const isLeaving = (sid) => { try { return localStorage.getItem(LEAVING) === sid; } catch { return false; } };

export const thisDevice = (sid) => ({
  sid, id: getDeviceId(), kind: protectedApp ? "app" : "web",
  name: desktop ? "EGY STEM Player · Windows" : deviceName(navigator.userAgent, navigator.maxTouchPoints),
});

/**
 * Keeps this sign-in on the student's list of devices, live.
 * { state: "checking" | "in" | "full", list }. onOut: an admin ended this sign-in, or the same device signed in again elsewhere.
 */
export function useDevice({ uid, sid, on, onOut }) {
  const [device, setDevice] = useState({ state: "checking" });
  const out = useRef(onOut);
  useEffect(() => { out.current = onOut; });
  useEffect(() => {
    if (!uid || !sid || !on) return undefined;
    const me = thisDevice(sid);
    let wasIn = false;
    const stop = onSnapshot(
      doc(db, "signIns", uid),
      async (snap) => {
        if (snap.metadata.hasPendingWrites || isLeaving(sid)) return;
        if (snap.metadata.fromCache && !snap.exists()) return setDevice({ state: "in" }); // offline: the server still decides
        const data = snap.data();
        const { state, next } = joinDevices(data, me);
        if (state === "out") return out.current("out");
        if (wasIn && !isListed(data, sid)) return out.current(listDevices(data).length ? "moved" : "out");
        if (state === "full") return setDevice({ state, list: listDevices(data), nextMove: nextMove(data) });
        if (next) await joinThisDevice(uid, me).catch(() => {}); // refused or offline: the page opens and the server decides
        wasIn = !next || wasIn;
        setDevice({ state: "in" });
      },
      () => setDevice({ state: "in" })
    );
    return () => { stop(); setDevice({ state: "checking" }); };
  }, [uid, sid, on]);
  return device;
}
