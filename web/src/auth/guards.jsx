import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthProvider";
import { PageSkeleton } from "../components/ui";
import OffDuty from "../components/OffDuty";

// UI convenience only. Every access decision is enforced again by Firestore rules and Cloud Functions.
export function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageSkeleton />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

export function RequireRole({ roles, children }) {
  const { user, role, loading } = useAuth();
  if (loading) return <PageSkeleton />;
  if (!user) return <Navigate to="/login" replace />;
  if (role === "offduty") return <OffDuty />;
  if (!roles.includes(role)) return <Navigate to="/learn" replace />;
  return children;
}
