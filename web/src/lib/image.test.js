import { expect, test } from "vitest";
import { imageProblem } from "./image";

test("only normal picture files are accepted", () => {
  expect(imageProblem({ type: "image/png", size: 5_000_000 })).toBe("");
  expect(imageProblem({ type: "image/jpeg", size: 1000 })).toBe("");
  for (const type of ["image/svg+xml", "application/pdf", "video/mp4", ""]) expect(imageProblem({ type, size: 10 })).toBe("type");
  expect(imageProblem({ type: "image/png", size: 30 * 1024 * 1024 })).toBe("size");
  expect(imageProblem(undefined)).toBe("type");
});
