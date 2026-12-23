import { afterEach, expect, test, vi } from "vitest";

vi.mock("../firebase/config", () => ({ auth: { currentUser: { getIdToken: async () => "token" } } }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });

const start = async (version) => {
  vi.stubEnv("VITE_USE_EMULATORS", "false");
  const sent = [];
  const requests = [];
  vi.stubGlobal("fetch", async (_, o) => {
    const { messages } = JSON.parse(o.body);
    sent.push(...messages);
    requests.push(messages.length);
    return { json: async () => ({ ok: true, version, left: 90, results: messages.map(() => "sent") }) };
  });
  return { sent, requests, ...(await import("./mailer")) };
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
test("a linked picture needs the newest script", async () => {
  const { sent, sendEmails } = await start(2);
  await expect(sendEmails("u", [{ ...mail, needs: 3, attach: async () => ({}) }], () => {})).rejects.toThrow("old-script");
  expect(sent).toEqual([]);
});
test("big certificates go in smaller requests, and every result lands on its own message", async () => {
  const { sent, requests, sendEmails } = await start(3);
  const big = "x".repeat(8_000_000);
  const got = [];
  await sendEmails("u", Array.from({ length: 5 }, (_, i) => ({ ...mail, to: `${i}@x.com`, needs: 3, attach: async () => ({ pdf: big }) })), (i, s) => got.push([i, s]));
  expect(requests.filter((n) => n > 0)).toEqual([3, 2]);
  expect(sent.map((m) => m.to)).toEqual(["0@x.com", "1@x.com", "2@x.com", "3@x.com", "4@x.com"]);
  expect(sent[0].needs).toBeUndefined();
  expect(got).toEqual([0, 1, 2, 3, 4].map((i) => [i, "sent"]));
});
