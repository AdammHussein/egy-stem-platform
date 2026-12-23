import { expect, test } from "vitest";
import { jpegPdf } from "./certificate";

test("the PDF holds the picture untouched, and its index points at every part", () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
  const bytes = jpegPdf(jpeg, 20, 14);
  const text = Array.from(bytes, (b) => String.fromCharCode(b)).join("");
  expect(text.startsWith("%PDF-1.4")).toBe(true);
  expect(text).toContain("/MediaBox [0 0 842 589]"); // the page is shaped like the picture
  expect(text).toContain(String.fromCharCode(...jpeg));
  const table = text.slice(text.lastIndexOf("xref\n0 6")).split("\n").slice(3, 8);
  table.forEach((row, i) => expect(text.slice(Number(row.slice(0, 10))).startsWith(`${i + 1} 0 obj`)).toBe(true));
  expect(text.slice(Number(text.match(/startxref\n(\d+)/)[1])).startsWith("xref")).toBe(true);
});
