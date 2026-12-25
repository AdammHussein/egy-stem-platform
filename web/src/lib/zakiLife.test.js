import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REACTIONS } from "./zaki";
import { WARDROBES } from "../components/ZakiOutfit";
import { strings } from "../i18n/strings";
import { FOCUS_MS, OUTFITS, SCENES, WARDROBE, ZakiLife, autoOutfit, autoScene, dayMood, draw } from "./zakiLife";
import * as lines from "./zakiLines";

const at = (iso) => new Date(iso);

describe("Zaki's life", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("goes through every line once before repeating, and never says the same one twice in a row", () => {
    let deck;
    let i;
    let last;
    for (let round = 0; round < 20; round++) {
      const seen = new Set();
      for (let n = 0; n < 5; n++) {
        [i, deck] = draw(deck, 5);
        expect(i).not.toBe(last);
        last = i;
        seen.add(i);
      }
      expect(seen.size).toBe(5);
    }
  });

  it("says everything in both languages", () => {
    const walk = (v) => {
      if (Array.isArray(v)) return v.forEach(walk);
      if (typeof v !== "object") return undefined;
      if ("en" in v) return expect(v.en && v.ar, JSON.stringify(v)).toBeTruthy();
      return Object.values(v).forEach(walk);
    };
    walk({ ...lines });
  });

  it("dresses for the season, the night and Friday", () => {
    expect(autoScene(11)).toBe("snow");
    expect(autoScene(3)).toBe("off");
    expect(autoScene(6)).toBe("beach");
    expect(autoOutfit(at("2026-12-23T14:00"), "snow")).toBe("stem");
    expect(autoOutfit(at("2026-12-23T14:00"), "snow", "farida")).toBe("stemSkirt");
    expect(autoOutfit(at("2026-12-23T18:00"), "snow")).toBe("coat");
    expect(autoOutfit(at("2026-12-23T23:00"), "snow")).toBe("pajamas");
    expect(autoOutfit(at("2026-04-03T14:00"), "off")).toBe("galabeya");
    expect(dayMood(13)).toBe("hungry");
    expect(SCENES).toContain(autoScene(new Date().getMonth()));
  });

  it("drops what he is doing for a grade, and queues a second one", () => {
    const z = new ZakiLife("u");
    z.act("dance");
    expect(z.state.act).toBe("dance");
    z.react({ name: "gradeLow" });
    z.react({ name: "gradeHigh" });
    expect(z.state).toMatchObject({ act: null, reaction: { name: "gradeLow" } });
    vi.advanceTimersByTime(REACTIONS.gradeLow.ms);
    expect(z.state.reaction.name).toBe("gradeHigh");
    vi.advanceTimersByTime(REACTIONS.gradeHigh.ms);
    expect(z.state.reaction).toBe(null);
  });

  it("stays silent on lesson pages and during focus", () => {
    const z = new ZakiLife("u");
    const chatter = vi.spyOn(z, "chatter").mockImplementation(() => {});
    z.calm = true;
    z.start();
    vi.advanceTimersByTime(10 * 60_000);
    expect(chatter).not.toHaveBeenCalled();
    z.calm = false;
    z.act("focus");
    vi.advanceTimersByTime(20 * 60_000);
    expect(chatter).not.toHaveBeenCalled();
    expect(z.state.act).toBe("focus");
    vi.advanceTimersByTime(FOCUS_MS - 20 * 60_000 + 10);
    expect(z.state.act).toBe("dance");
    z.stop();
  });

  it("keeps a focus session across a reload", () => {
    const z = new ZakiLife("u");
    z.act("focus");
    z.stop();
    const again = new ZakiLife("u");
    again.start();
    expect(again.state.act).toBe("focus");
    again.stop();
  });

  it("is full after four snacks, and hungry again later", () => {
    const z = new ZakiLife("u");
    for (let i = 0; i < 6; i++) z.eat("🍕");
    expect(z.prefs.meals).toHaveLength(4);
    vi.advanceTimersByTime(31 * 60_000);
    z.eat("🍕");
    expect(z.prefs.meals).toHaveLength(1);
  });

  it("speaks Arabic as a girl when she is Farida, and only wears her own clothes", () => {
    const z = new ZakiLife("u");
    z.save({ outfit: "suit" });
    z.configure({ lang: "ar", buddy: "farida" });
    expect(z.text(lines.SAY.hi)).toBe(lines.SAY.hi.f);
    expect(OUTFITS.farida).toContain(z.state.outfit);
    z.configure({ lang: "ar", buddy: "zaki" });
    expect(z.text(lines.SAY.hi)).toBe(lines.SAY.hi.ar);
    expect(z.state.outfit).toBe("suit");
  });

  it("has a drawing for every outfit", () => {
    for (const who of ["zaki", "farida"]) expect(Object.keys(WARDROBES[who]).sort()).toEqual([...OUTFITS[who]].sort());
  });

  it("names every outfit and group in both languages", () => {
    for (const lang of ["en", "ar"]) for (const who of ["zaki", "farida"]) for (const [group, fits] of Object.entries(WARDROBE[who])) {
      expect(strings[lang][`zaki.group.${group}`], group).toBeTruthy();
      for (const id of fits) expect(strings[lang][`zaki.fit.${id}`], id).toBeTruthy();
    }
  });

  it("does what a yes promises", () => {
    const z = new ZakiLife("u");
    z.ask(lines.QUESTIONS.find((q) => q.do === "dance"));
    z.state.say.choices.yes();
    vi.advanceTimersByTime(1500);
    expect(z.state.act).toBe("dance");
  });
});
