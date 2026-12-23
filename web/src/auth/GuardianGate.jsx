import { Navigate } from "react-router-dom";
import { doc } from "firebase/firestore";
import { db } from "../firebase/config";
import { useLive } from "../lib/useFirestore";
import { PageSkeleton } from "../components/ui";
import { useAuth } from "./AuthProvider";

/** true once we know that a student under 18 has no guardian details yet. firestore.rules refuse their course requests until they do. */
// eslint-disable-next-line react-refresh/only-export-components
export function useNeedsGuardian() {
  const { user, role, profile } = useAuth();
  const minor = Boolean(user && role === "student" && profile && profile.ageGroup !== "18+");
  const info = useLive(minor ? doc(db, "studentInfo", user.uid) : null, minor ? `info-${user.uid}` : null);
  return minor && !info.loading && !info.error && !info.data?.parentPhone;
}

function ToForm() {
  const { user } = useAuth();
  const consent = useLive(doc(db, "consents", user.uid), `consent-${user.uid}`);
  if (consent.loading) return <PageSkeleton />;
  return <Navigate to={consent.data ? "/my-info" : "/consent"} replace state={{ need: true }} />;
}

/** Student pages open only after the guardian's details are in. */
export default function GuardianGate({ children }) {
  return useNeedsGuardian() ? <ToForm /> : children;
}
