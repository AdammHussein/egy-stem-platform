import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { onIdTokenChanged, signOut } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase/config";

const AuthContext = createContext(null);

/**
 * user    - Firebase user (or null)
 * role    - from the ID token's custom claim, set only by the setRole function. Default "student".
 * profile - users/{uid} document
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined);
  const [role, setRole] = useState("student");
  const [profile, setProfile] = useState(null);

  useEffect(
    () =>
      onIdTokenChanged(auth, async (u) => {
        if (!u) {
          setUser(null);
          setRole("student");
          setProfile(null);
          return;
        }
        const token = await u.getIdTokenResult();
        setRole(token.claims.role || "student");
        setUser(u);
      }),
    []
  );

  useEffect(() => {
    if (!user) return undefined;
    return onSnapshot(
      doc(db, "users", user.uid),
      (snap) => {
        const data = snap.exists() ? { id: snap.id, ...snap.data() } : null;
        setProfile(data);
        // Role changed on the server (mirror field): refresh the token so the claim updates.
        // setRole revokes refresh tokens, so a failed refresh means: sign in again.
        if (data?.role && data.role !== role) user.getIdToken(true).catch(() => signOut(auth));
      },
      () => setProfile(null)
    );
  }, [user, role]);

  const value = useMemo(
    () => ({
      user,
      role,
      profile,
      loading: user === undefined,
      isAdmin: role === "admin",
      isStaff: role === "admin" || role === "instructor",
      logout: () => signOut(auth),
    }),
    [user, role, profile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext);
}
