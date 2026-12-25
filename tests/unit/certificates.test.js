import assert from "node:assert/strict";
import { test } from "node:test";
import { certificateGap, readLinks, studentIn } from "../../shared/logic/certificates.js";

const a = { uid: "a", code: "EG26-0001", nameEn: "Mariam Ahmed Ali", nameAr: "مريم أحمد علي", email: "mariam@example.com" };
const b = { uid: "b", code: "EG26-0002", nameEn: "Omar Khaled", nameAr: "عمر خالد", email: "omar@example.com" };
const noCode = { uid: "c", code: "", nameEn: "", nameAr: "", name: "Youssef", email: "" };
const all = [a, b, noCode];
const who = (text, list = all) => studentIn(text, list)?.uid ?? null;

test("a file finds its student by code or full name", () => {
  for (const name of ["EG26-0001.pdf", "certificate_eg260001 (1).png", "Mariam Ahmed Ali.pdf", "mariam-ahmed-ali certificate.PDF", "مريم احمد على.pdf", "شهادة مريم أحمد علي.jpg"]) assert.equal(who(name), "a", name);
  assert.equal(who("Youssef.pdf"), "c");
});
test("it never guesses", () => {
  for (const name of ["Mariam.pdf", "1.pdf", "", "EG26-00012.pdf", "Mariam Ahmed Ali Hassan.pdf", "EG26-0001 EG26-0002.pdf"]) assert.equal(who(name), null, name);
  assert.equal(who("Omar Khaled.pdf", [b, { ...b, uid: "twin", code: "EG26-0009" }]), null); // two students, one name
});
test("links pasted from a sheet, in any column order, with its headings", () => {
  const { links, problems } = readLinks([
    "Name\tCode\tImage url",
    "Mariam\tEG26-0001\thttps://ik.imagekit.io/x/m%201.png?updatedAt=1",
    "https://ik.imagekit.io/x/o.png,omar@example.com",
    "",
    "Someone Else\thttps://ik.imagekit.io/x/s.png",
    "EG26-0002\thttp://unsafe.example/o.png",
  ].join("\r\n"), all);
  assert.deepEqual(links, { a: "https://ik.imagekit.io/x/m%201.png?updatedAt=1", b: "https://ik.imagekit.io/x/o.png" });
  assert.deepEqual(problems.map((p) => p.why), ["student", "link"]);
});
test("a certificate is complete with a picture and a PDF, or a picture file alone", () => {
  const f = { name: "x", size: 1, parts: 1 };
  assert.deepEqual([undefined, {}, { pdf: f }, { imageUrl: "https://x" }, { imageUrl: "https://x", pdf: f }, { jpeg: f }].map(certificateGap), ["picture", "picture", "picture", "pdf", "", ""]);
});

test("codes that start with the number, like 2562ES", () => {
  const list = [{ uid: "a", code: "2562ES" }, { uid: "b", code: "12562ES" }, { uid: "c", code: "2562ESP" }];
  for (const [name, uid] of [["2562ES.pdf", "a"], ["certificate-2562es.pdf", "a"], ["12562ES.pdf", "b"], ["2562ESP.pdf", "c"], ["2563ES.pdf", undefined]]) assert.equal(studentIn(name, list)?.uid, uid, name);
});
