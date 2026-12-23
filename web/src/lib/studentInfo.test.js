import { expect, test } from "vitest";
import { INFO_KEYS, infoProblems } from "./studentInfo";

const t = (k) => k;
const good = { nameAr: "مريم أحمد", nameEn: "Mariam Ahmed", email: "m@example.com", whatsapp: "01000000001", governorate: "Giza", school: "STEM", gradeLevel: "5", parentName: "", parentPhone: "", relation: "" };

test("a guardian is asked for only where one is required", () => {
  expect(infoProblems(good, { parent: false }, t)).toEqual({});
  expect(Object.keys(infoProblems(good, { parent: true }, t))).toEqual(["parentName", "parentPhone", "relation"]);
});
test("what the database would refuse is caught first", () => {
  const bad = infoProblems({ ...good, nameAr: "Mariam", nameEn: "مريم", email: "m@x", whatsapp: "12ab", parentPhone: "5" }, { parent: false }, t);
  expect(bad).toEqual({ nameAr: "info.badNameAr", nameEn: "info.badNameEn", email: "info.badEmail", whatsapp: "info.badPhone", parentPhone: "info.badPhone" });
  const empty = Object.fromEntries(INFO_KEYS.map((k) => [k, " "]));
  expect(Object.keys(infoProblems(empty, { parent: true }, t)).sort()).toEqual([...INFO_KEYS].sort());
});
