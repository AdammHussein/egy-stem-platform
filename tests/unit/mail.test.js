// mail/Code.gs runs in Google Apps Script; here its Google services are replaced by small stand-ins.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const code = readFileSync(new URL("../../mail/Code.gs", import.meta.url), "utf8").replace("__PROJECT_ID__", "demo");
function run(request, { quota = 100 } = {}) {
  const sent = [];
  const asked = [];
  const ctx = {
    UrlFetchApp: { fetch: (url, o) => { asked.push(url); return { getResponseCode: () => (o.headers.Authorization === "Bearer admin-token" ? 200 : 403) }; } },
    MailApp: { getRemainingDailyQuota: () => quota - sent.length, sendEmail: (m) => sent.push(m) },
    Utilities: { base64Decode: (s) => Buffer.from(s, "base64").toString(), newBlob: (data, type, name) => ({ data, type, name }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => "school@example.com" }) },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (text) => ({ setMimeType: () => text }) },
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  ctx.event = { postData: { contents: typeof request === "string" ? request : JSON.stringify(request) } };
  return { reply: JSON.parse(vm.runInContext("doPost(event)", ctx)), sent, asked };
}
const mail = (to) => ({ to, subject: "Hi", html: "<p>Hi</p>", text: "Hi" });

test("an admin's request is sent, one email per student", () => {
  const { reply, sent, asked } = run({ idToken: "admin-token", messages: [mail("a@x.com"), mail("b@x.com")] });
  assert.deepEqual(reply, { ok: true, results: ["sent", "sent"], left: 98, from: "school@example.com", version: 3 });
  assert.deepEqual(sent.map((m) => m.to), ["a@x.com", "b@x.com"]);
  assert.match(asked[0], /projects\/demo\/.*mailSettings\/main$/);
});
test("anyone else sends nothing", () => {
  for (const idToken of [undefined, "", "student-token", 5]) {
    const { reply, sent } = run({ idToken, messages: [mail("a@x.com")] });
    assert.deepEqual([reply.ok, sent.length], [false, 0]);
  }
  assert.equal(run("not json").reply.ok, false);
});
test("one address per message, 10 per request, and it stops at the daily limit", () => {
  assert.deepEqual(run({ idToken: "admin-token", messages: [mail("a@x.com,b@x.com"), mail("no")] }).reply.results, ["bad-address", "bad-address"]);
  assert.equal(run({ idToken: "admin-token", messages: Array(30).fill(mail("a@x.com")) }).sent.length, 10);
  assert.deepEqual(run({ idToken: "admin-token", messages: [mail("a@x.com"), mail("b@x.com")] }, { quota: 1 }).reply.results, ["sent", "quota"]);
});
test("a certificate goes in the message and as a PDF, and only where there is one", () => {
  const b64 = (s) => Buffer.from(s).toString("base64");
  const { sent } = run({ idToken: "admin-token", messages: [{ ...mail("a@x.com"), certificate: { jpeg: b64("picture"), pdf: b64("file") } }, mail("b@x.com")] });
  assert.equal(sent[0].inlineImages.certificate.data, "picture");
  assert.deepEqual({ ...sent[0].attachments[0] }, { data: "file", type: "application/pdf", name: "EGY-STEM-Certificate.pdf" });
  assert.equal(sent[1].attachments, undefined);
});
test("a certificate whose picture is a link brings only its PDF", () => {
  const { reply, sent } = run({ idToken: "admin-token", messages: [{ ...mail("a@x.com"), certificate: { pdf: Buffer.from("file").toString("base64") } }] });
  assert.deepEqual([reply.results[0], sent[0].inlineImages, sent[0].attachments[0].data], ["sent", undefined, "file"]);
});
