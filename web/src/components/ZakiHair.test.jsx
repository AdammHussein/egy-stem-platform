import { expect, test } from "vitest";
import { HAIRS, readLook, tintsOf } from "./ZakiHair";
import { strings } from "../i18n/strings";

test("a saved look is read back, and anything unknown falls back safely", () => {
  expect(readLook("hijab-navy")).toEqual({ hair: "hijab", tint: "navy" });
  expect(readLook("hijabWide-brown")).toEqual({ hair: "hijabWide", tint: "beige" });
  for (const bad of ["", null, "nope-red", "constructor-toString"]) expect(readLook(bad)).toEqual({ hair: "buns", tint: "brown" });
});

test("every style and colour has a name in both languages", () => {
  for (const lang of ["en", "ar"]) for (const hair of Object.keys(HAIRS)) {
    expect(strings[lang][`zaki.hair.${hair}`]).toBeTruthy();
    for (const tint of Object.keys(tintsOf(hair))) expect(strings[lang][`zaki.tint.${tint}`]).toBeTruthy();
  }
});
