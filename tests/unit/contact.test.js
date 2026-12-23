import test from "node:test";
import assert from "node:assert/strict";
import { COUNTRIES, cleanPhone, digits, emailOk, emailText, phoneOk, readPhone, samePhone, writePhone } from "../../shared/logic/contact.js";

test("numbers saved before country codes are Egyptian; the others keep their country", () => {
  for (const v of ["01001234567", "1001234567", "+20 100 123 4567", "00201001234567", "201001234567", "٠١٠٠١٢٣٤٥٦٧"]) assert.equal(cleanPhone(v), "+201001234567", v);
  assert.deepEqual(readPhone("+966501234567"), { country: "SA", number: "501234567" });
  assert.deepEqual(readPhone("+12025550123"), { country: "US", number: "2025550123" });
  assert.equal(cleanPhone(""), "");
  assert.equal(cleanPhone(undefined), "");
});
test("letters never get in, and a leading 0 is dropped", () => {
  assert.equal(digits("a1b2 ۳"), "123");
  assert.equal(writePhone("SA", "0501234567"), "+966501234567");
  assert.equal(writePhone("EG", "0"), "");
});
test("Egyptian mobiles are checked exactly", () => {
  for (const v of ["+201001234567", "+201112345678", "+966501234567"]) assert.ok(phoneOk(v), v);
  for (const v of ["+20100123456", "+2010012345678", "+201301234567", "+20223456789", "01001234567", "+9665", ""]) assert.ok(!phoneOk(v), v);
});
test("one number written two ways is still the same number", () => {
  assert.ok(samePhone("01001234567", "+201001234567"));
  assert.ok(!samePhone("", ""));
});
test("every country appears once, with a code", () => {
  assert.equal(new Set(COUNTRIES.map(([c]) => c)).size, COUNTRIES.length);
  for (const [c, d] of COUNTRIES) assert.match(c + d, /^[A-Z]{2}[1-9]\d{0,2}$/);
});
test("emails", () => {
  for (const v of ["a@example.com", "omar.ali+1@mail.school.eg"]) assert.ok(emailOk(v), v);
  for (const v of ["a@example", "a b@example.com", "omar", "@x.com", "a@b..com", "عمر@example.com", "01001234567"]) assert.ok(!emailOk(v), v);
  assert.equal(emailText(" omar عمر@example.com"), "omar@example.com");
});
