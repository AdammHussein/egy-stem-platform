import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { onIdTokenChanged, signOut } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { rememberLoginEmail } from "../firebase/api";
import { auth, db } from "../firebase/config";
import { useNow } from "../lib/useNow";
import { can, offDuty } from "../../../shared/logic/staff.js";

const AuthContext = createContext(null);

/**
 * user    - Firebase user (or null)
 * role    - from roles/{uid}, which only admins can write; without one, the ID token's claim
 *           (the first admin, scripts/make-admin.mjs). Default "student". firestore.rules use the same order.
 *           "offduty" = a mentor or instructor locked outside their work hours.
 * can(p)  - is this staff switch on for me (content, grades, attendance, messages)
 * profile - users/{uid} document
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined);
  const [claim, setClaim] = useState("student");
  const [roleDoc, setRoleDoc] = useState(undefined); // undefined = still loading, null = none
  const [profile, setProfile] = useState(null);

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
    return () => {
      stopRole();
      stopProfile();
      setRoleDoc(undefined);
    };
  }, [uid]);

  const now = useNow(30_000);
  const role = offDuty(roleDoc, now) ? "offduty" : roleDoc?.role || claim;
  const loading = user === undefined || (!!user && roleDoc === undefined);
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
      logout: () => signOut(auth),
    }),
    [user, role, roleDoc, profile, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext);
}
