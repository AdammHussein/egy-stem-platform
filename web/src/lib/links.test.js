import { expect, test } from "vitest";
import { httpsLink, safeLinks } from "./links";

test("a course's links are full https addresses", () => {
  expect(httpsLink("tinkercad.com")).toBe("https://tinkercad.com/");
  expect(httpsLink(" https://www.arduino.cc/en/software ")).toBe("https://www.arduino.cc/en/software");
  for (const bad of ["", "http://a.com", "javascript:alert(1)", "two words", "localhost", null]) expect(httpsLink(bad)).toBe("");
});
test("anything else saved by hand is never shown", () => {
  expect(safeLinks([{ title: "A", url: "https://a.com/" }, { title: "B", url: "javascript:alert(1)" }, null, { url: "https://c.com/" }])).toEqual([{ title: "A", url: "https://a.com/" }]);
  expect(safeLinks(undefined)).toEqual([]);
});
