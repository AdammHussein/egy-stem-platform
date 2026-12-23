import { test } from "node:test";
import assert from "node:assert/strict";
import { accountName, firstTwoNames } from "../../shared/logic/names.js";

test("certificates get the first and second name only", () => {
  const cases = {
    "Mariam Ahmed Ali": "Mariam Ahmed", "  salma   saed ": "Salma Saed", yasmeen: "Yasmeen", "": "",
    "Abd El Rahman Mohamed Ali": "Abd El Rahman Mohamed", "Abdelrahman Mohamed Ali": "Abdelrahman Mohamed", "Omar Abdel Aziz Hassan": "Omar Abdel Aziz",
    "Nour El Din Ahmed Samy": "Nour El Din Ahmed", "Mohamed El Sayed Ali": "Mohamed El Sayed", "Seif Eldin Omar": "Seif Eldin Omar", "Abu Bakr Omar Ali": "Abu Bakr Omar",
  };
  for (const [full, short] of Object.entries(cases)) assert.equal(firstTwoNames(full), short);
});

test("the account name is the English name, tidied", () => {
  assert.equal(accountName("  Omar   Khaled "), "Omar Khaled");
  assert.equal(accountName(`${"a".repeat(79)} bcd`).length, 79);
});
