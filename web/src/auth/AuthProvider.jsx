import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { deleteUser, onIdTokenChanged, signOut } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { leaveThisDevice, moveToThisDevice, rememberLoginEmail } from "../firebase/api";
import { auth, db } from "../firebase/config";
import { useNow } from "../lib/useNow";
import { markLeaving, thisDevice, useDevice } from "./useDevice";
import { can, offDuty } from "../../../shared/logic/staff.js";

const AuthContext = createContext(null);

/**
 * user    - Firebase user (or null)
 * role    - from roles/{uid}, which only admins can write; without one, the ID token's claim
 *           (the first admin, scripts/make-admin.mjs). Default "student". firestore.rules use the same order.
 *           "offduty" = a mentor or instructor locked outside their work hours.
 * can(p)  - is this staff switch on for me (content, grades, attendance, messages)
 * profile - users/{uid} document
 * device  - students only: is this sign-in one of their allowed devices (useDevice.js)
 * ended   - "out": an admin signed this device out. "moved": the account was opened on another one. "removed": an admin deleted the account. The login page says so
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined);
  const [claim, setClaim] = useState("student");
  const [roleDoc, setRoleDoc] = useState(undefined); // undefined = still loading, null = none
  const [profile, setProfile] = useState(null);
  const [sid, setSid] = useState(null);
  const [ended, setEnded] = useState("");

  useEffect(
    () =>
      onIdTokenChanged(auth, async (u) => {
        if (!u) {
          setUser(null);
          setClaim("student");
          setRoleDoc(undefined);
          setProfile(null);
          return;
        }
        const token = await u.getIdTokenResult();
        setClaim(token.claims.role || "student");
        setSid(String(token.claims.auth_time));
        setEnded("");
        setUser(u);
        rememberLoginEmail(u).catch(() => {}); // tried again next time
      }),
    []
  );

  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return undefined;
    const stopRole = onSnapshot(
      doc(db, "roles", uid),
      (snap) => {
        if (snap.data()?.disabled) signOut(auth);
        setRoleDoc(snap.exists() ? snap.data() : null);
      },
      () => setRoleDoc(null)
    );
    const stopProfile = onSnapshot(
      doc(db, "users", uid),
      (snap) => setProfile(snap.exists() ? { id: snap.id, ...snap.data() } : null),
      () => setProfile(null)
    );
    // An admin deleted this account. The sign-in is all that is left, and only its owner may erase that:
    // Firebase allows it right after signing in, otherwise it happens the next time they try.
    const stopRemoved = onSnapshot(
      doc(db, "removed", uid),
      async (snap) => {
        if (!snap.exists() || snap.metadata.fromCache || auth.currentUser?.uid !== uid) return;
        await deleteUser(auth.currentUser).catch(() => signOut(auth));
        setEnded("removed");
      },
      () => {}
    );
    return () => {
      stopRemoved();
      stopRole();
      stopProfile();
      setRoleDoc(undefined);
    };
  }, [uid]);

  const now = useNow(30_000);
  const role = offDuty(roleDoc, now) ? "offduty" : roleDoc?.role || claim;
  const isStudent = Boolean(user) && roleDoc !== undefined && role === "student";
  const device = useDevice({ uid, sid, on: isStudent, onOut: (why) => { setEnded(why); signOut(auth); } });
  const loading = user === undefined || (!!user && roleDoc === undefined) || (isStudent && device.state === "checking");
  const value = useMemo(
    () => ({
      user,
      role,
      profile,
      loading,
      isAdmin: role === "admin",
      isStaff: role === "admin" || role === "instructor",
      can: (p) => can(role, roleDoc?.perms, p),
      hours: roleDoc?.hours || null,
      device: isStudent ? device : { state: "in" },
      ended,
      moveHere: () => moveToThisDevice(uid, thisDevice(sid)),
      logout: async () => {
        if (isStudent && sid) {
          markLeaving(sid);
          // Offline this never settles, and logging out shouldn't wait for it.
          await Promise.race([leaveThisDevice(uid, thisDevice(sid)).catch(() => {}), new Promise((done) => setTimeout(done, 2000))]);
        }
        await signOut(auth);
      },
    }),
    [user, uid, sid, role, roleDoc, profile, loading, isStudent, device, ended]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext);
}
