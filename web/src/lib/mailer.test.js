import { afterEach, expect, test, vi } from "vitest";

vi.mock("../firebase/config", () => ({ auth: { currentUser: { getIdToken: async () => "token" } } }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });

const start = async (version) => {
  vi.stubEnv("VITE_USE_EMULATORS", "false");
  const sent = [];
  vi.stubGlobal("fetch", async (_, o) => {
    const { messages } = JSON.parse(o.body);
    sent.push(...messages);
    return { json: async () => ({ ok: true, version, left: 90, results: messages.map(() => "sent") }) };
  });
  return { sent, ...(await import("./mailer")) };
};
const mail = { to: "a@x.com", subject: "s", html: "h", text: "t" };

test("certificates are not sent through an older script, which would drop them", async () => {
  const { sent, sendEmails } = await start(undefined);
  await expect(sendEmails("u", [{ ...mail, attach: async () => ({}) }], () => {})).rejects.toThrow("old-script");
  expect(sent).toEqual([]);
  await sendEmails("u", [mail], () => {}); // messages without one still go
  expect(sent).toEqual([mail]);
});
test("each certificate is made for its own message", async () => {
  const { sent, sendEmails } = await start(2);
  await sendEmails("u", [{ ...mail, attach: async () => ({ pdf: "1" }) }, { ...mail, to: "b@x.com", attach: async () => ({ pdf: "2" }) }], () => {});
  expect(sent.map((m) => [m.to, m.certificate.pdf])).toEqual([["a@x.com", "1"], ["b@x.com", "2"]]);
});
