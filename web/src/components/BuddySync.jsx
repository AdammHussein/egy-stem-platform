import { useEffect } from "react";
import { useAuth } from "../auth/AuthProvider";
import { setBuddy } from "../lib/buddy";

/** The signed-in student's own choice wins over whatever this device showed last. */
export default function BuddySync() {
  const { profile, role, loading } = useAuth();
  const buddy = role !== "student" ? "zaki" : profile && (profile.buddy || "zaki");
  useEffect(() => {
    if (!loading && buddy) setBuddy(buddy);
  }, [loading, buddy]);
  return null;
}
