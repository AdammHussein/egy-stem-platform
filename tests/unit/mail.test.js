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
  assert.deepEqual(reply, { ok: true, results: ["sent", "sent"], left: 98, from: "school@example.com" });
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
