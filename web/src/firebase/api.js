import { httpsCallable } from "firebase/functions";
import { functions } from "./config";

const call = (name) => async (data) => (await httpsCallable(functions, name)(data)).data;

// Admin
export const setRole = call("setRole");
export const setEnrollment = call("setEnrollment");
export const reviewConsent = call("reviewConsent");
export const findUsers = call("findUsers");
export const setUserDisabled = call("setUserDisabled");
export const listDevices = call("listDevices");
export const resetDevices = call("resetDevices");
export const issueLicense = call("issueLicense");

// Instructor
export const refreshCourseStats = call("refreshCourseStats");

// Student
export const askAssistant = call("askAssistant");

/** Human-readable message for callable errors. */
export function errorMessage(err, t) {
  const code = String(err?.code || "").replace("functions/", "");
  if (err?.message === "parental-consent-required") return t("err.consent");
  const map = {
    "permission-denied": t("err.permission"),
    unauthenticated: t("err.login"),
    unavailable: t("err.unavailable"),
    "not-found": t("err.notFound"),
  };
  return map[code] || err?.message || t("err.generic");
}
