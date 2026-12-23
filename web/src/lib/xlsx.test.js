import { describe, expect, it } from "vitest";
import { makeXlsx } from "./xlsx";

const text = (rows, extra) => new TextDecoder().decode(makeXlsx([{ name: "A/B", rows, ...extra }]));

describe("Excel files", () => {
  it("keeps phone numbers and formulas as plain text, and numbers as numbers", () => {
    const x = text([["Phone", "Score"], ["01001234567", 212.5], ["=1+1", 0]]);
    expect(x).toContain('t="inlineStr"><is><t xml:space="preserve">01001234567</t>');
    expect(x).toContain("<v>212.5</v>");
    expect(x).toContain("<v>0</v>");
    expect(x).toContain(">=1+1</t>");
    expect(x).not.toContain("<f>");
  });
  it("escapes names, opens right to left, and cleans sheet names", () => {
    const x = text([["الاسم"], ["<Omar> & \"Co\""]], { rtl: true });
    expect(x).toContain("&lt;Omar&gt; &amp; &quot;Co&quot;");
    expect(x).toContain('rightToLeft="1"');
    expect(x).toContain('sheet name="A B"');
  });
});
