import { beforeEach, expect, test, vi } from "vitest";
import { sendPasswordResetEmail } from "firebase/auth";
import { getDoc } from "firebase/firestore";
import mailScript from "../../../mail/Code.gs?raw";
import { fillMailScript } from "./mailer";
import { requestPasswordLink } from "./passwordLink";
import { RESET_EMAIL, RESET_PAGE } from "./emailTemplates";

vi.hoisted(() => vi.stubEnv("VITE_USE_EMULATORS", "false")); // the test copy never asks the script
vi.mock("firebase/auth", () => ({ sendPasswordResetEmail: vi.fn() }));
vi.mock("firebase/firestore", () => ({ doc: vi.fn(), getDoc: vi.fn() }));
vi.mock("../firebase/config", () => ({ auth: {}, db: {} }));

const script = (url, answer) => {
  getDoc.mockResolvedValue({ data: () => (url ? { url } : undefined) });
  const fetch = vi.fn(async () => ({ json: async () => answer }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
beforeEach(() => vi.resetAllMocks());

test("the script sends it when it can, and only the address and language leave the browser", async () => {
  const fetch = script("https://script", { ok: true });
  await requestPasswordLink(" kid@x.com ", "ar");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ reset: { email: "kid@x.com", lang: "ar" } });
  expect(sendPasswordResetEmail).not.toHaveBeenCalled();
});
test("Firebase's own email is the backup: no script, a busy one, or a broken one", async () => {
  script("", {});
  await requestPasswordLink("kid@x.com", "en");
  script("https://script", { ok: false, error: "busy" });
  await requestPasswordLink("kid@x.com", "en");
  script("https://script").mockRejectedValue(new Error("offline"));
  await requestPasswordLink("kid@x.com", "en");
  expect(sendPasswordResetEmail).toHaveBeenCalledTimes(3);
});
test("the copied script is complete, valid, and holds the email exactly", () => {
  const code = fillMailScript(mailScript, "demo");
  expect(code).not.toMatch(/__[A-Z_]+__/);
  const got = new Function(`${code}; return [PROJECT, RESET_PAGE, RESET_SUBJECT, RESET_HTML];`)();
  expect(got).toEqual(["demo", RESET_PAGE, RESET_EMAIL.subject, RESET_EMAIL.body]);
});
