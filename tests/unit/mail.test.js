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
  assert.deepEqual(reply, { ok: true, results: ["sent", "sent"], left: 98, from: "school@example.com", version: 4 });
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

// ---- The password email: the one thing anybody may ask for ----
const PAGE = "https://site.example/reset-password";
function mailbox({ accounts = [], quota = 100, status = 200 } = {}) {
  const sent = [];
  const cache = new Map();
  const ctx = {
    console,
    UrlFetchApp: { fetch: (url, o) => {
      assert.match(url, /projects\/demo\/accounts:sendOobCode$/);
      const { email, returnOobLink, requestType } = JSON.parse(o.payload);
      assert.deepEqual([returnOobLink, requestType, o.headers.Authorization], [true, "PASSWORD_RESET", "Bearer script-token"]);
      const body = status !== 200 ? { error: { message: "PERMISSION_DENIED" } } : accounts.includes(email) ? { email, oobLink: "https://demo.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=Ab_9-x&apiKey=k" } : { email };
      return { getResponseCode: () => status, getContentText: () => JSON.stringify(body) };
    } },
    ScriptApp: { getOAuthToken: () => "script-token" },
    MailApp: { getRemainingDailyQuota: () => quota - sent.length, sendEmail: (m) => sent.push(m) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    Utilities: { DigestAlgorithm: { SHA_256: 1 }, computeDigest: (_, s) => s, base64EncodeWebSafe: String },
    Session: { getEffectiveUser: () => ({ getEmail: () => "school@example.com" }) },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (text) => ({ setMimeType: () => text }) },
  };
  vm.createContext(ctx);
  vm.runInContext(code.replace("__RESET_PAGE__", PAGE).replace("__RESET_SUBJECT__", "New password").replace("__RESET_HTML__", '<b>%EMAIL%</b><a href="%LINK%">go</a><a href="%LINK%">go</a>'), ctx);
  return { sent, ask: (reset, more) => { ctx.event = { postData: { contents: JSON.stringify({ reset, ...more }) } }; return JSON.parse(vm.runInContext("doPost(event)", ctx)); } };
}

test("the password email opens our own page, in our own words whatever the request says", () => {
  const box = mailbox({ accounts: ["kid@x.com"] });
  assert.deepEqual(box.ask({ email: " Kid@X.com ", lang: "ar", html: "<p>spam</p>", subject: "spam" }, { messages: [mail("other@x.com")] }), { ok: true });
  assert.equal(box.sent.length, 1);
  assert.deepEqual([box.sent[0].to, box.sent[0].subject], ["kid@x.com", "New password"]);
  assert.equal(box.sent[0].htmlBody.split(PAGE + "?mode=resetPassword&amp;oobCode=Ab_9-x&amp;lang=ar").length, 3);
  assert.doesNotMatch(box.sent[0].htmlBody, /spam|%/);
});
test("an address without an account gets the same answer and no email", () => {
  const box = mailbox({ accounts: ["kid@x.com"] });
  assert.deepEqual(box.ask({ email: "who@x.com" }), box.ask({ email: "kid@x.com" }));
  assert.deepEqual(box.sent.map((m) => m.to), ["kid@x.com"]);
});
test("password emails are counted: 3 per address, 25 in all, and 20 are kept for the admins", () => {
  const accounts = Array.from({ length: 40 }, (_, i) => `s${i}@x.com`);
  const one = mailbox({ accounts });
  assert.deepEqual([1, 2, 3, 4].map(() => one.ask({ email: "s1@x.com" }).ok), [true, true, true, false]);
  const all = mailbox({ accounts });
  accounts.forEach((email) => all.ask({ email }));
  assert.equal(all.sent.length, 25);
  assert.deepEqual(mailbox({ accounts, quota: 20 }).ask({ email: "s1@x.com" }), { ok: false, error: "busy" });
});
test("bad addresses and a script without access are refused, so the site can use Firebase's email", () => {
  for (const email of ["", "a@x.com,b@x.com", "a@x", '"<b>"@x.com', null]) assert.equal(mailbox().ask({ email }).ok, false);
  const box = mailbox({ accounts: ["kid@x.com"], status: 403 });
  assert.deepEqual([box.ask({ email: "kid@x.com" }), box.sent.length], [{ ok: false, error: "no-access" }, 0]);
});
