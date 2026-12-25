// Zaki's behaviour, with no React in it: what he does next, what he says, what he wears.
// It only wakes up on timers a few times a minute; the browser's own animations do all the moving.
import { REACTIONS } from "./zaki";
import { FELL, JOKES, LIFTED, LINES, MOOD_LINES, QUESTIONS, SAY, SCENE_LINES, SCENE_QUESTIONS, SET_DOWN } from "./zakiLines";

const JOBS = ["engineer", "lab", "doctor", "chef", "artist", "astro"];
const FUN = ["hero", "explorer", "detective", "scout", "diver", "rock", "party", "cinema"];
/** The clothes in the Style tab, group by group. */
export const WARDROBE = {
  zaki: {
    daily: ["stem", "none", "hoodie", "sweater", "gym", "jersey", "pajamas", "coat", "raincoat", "beach"],
    fancy: ["suit", "tux", "tuxRed", "tuxWhite"],
    egypt: ["galabeya", "farm", "saidi", "olive", "eid", "pharaoh"],
    jobs: JOBS,
    fun: FUN,
  },
  farida: {
    daily: ["stem", "stemSkirt", "none", "dress", "overalls", "hoodie", "sweater", "gym", "jersey", "pajamas", "coat", "raincoat", "beach"],
    fancy: ["gold", "emerald", "rose", "night", "ruby", "princess"],
    egypt: ["galabeya", "farm", "floral", "floralRed", "abaya", "eid", "pharaoh"],
    jobs: JOBS,
    fun: FUN,
  },
};
export const OUTFITS = { zaki: Object.values(WARDROBE.zaki).flat(), farida: Object.values(WARDROBE.farida).flat() };
export const SCENES = ["snow", "rain", "beach", "off"];
export const FOODS = ["🍕", "🌯", "🍩", "🍉", "🧆", "🥕", "🔋"];
const TRICK_SPEED = 240; // he hurries when there's something to do
export const FOCUS_MS = 25 * 60_000;
const CHAT_GAP = { quiet: [120, 240], normal: [40, 90], chatty: [15, 30] }; // seconds
const FULL_AFTER = 4;
const FULL_MS = 30 * 60_000;

const DEFAULTS = {
  show: true, chat: "normal", sound: false, follow: true, breaks: true, outfit: "auto", scene: "auto",
  todo: "", best: 0, focusEnds: 0, meals: [], decks: {},
};

export function dayMood(hour) {
  if (hour >= 6 && hour < 12) return "sleepy";
  if (hour >= 12 && hour < 16) return "hungry";
  if (hour >= 16 && hour < 22) return "hyped";
  return "tired";
}

/** By season. Rain can only be chosen by hand: the site never looks up a child's weather. */
export function autoScene(month) {
  if (month === 11 || month <= 1) return "snow";
  return month === 6 || month === 7 ? "beach" : "off";
}

export function autoOutfit(date, scene, buddy = "zaki") {
  const h = date.getHours();
  const day = date.getDay();
  if (h >= 22 || h < 6) return "pajamas";
  if (scene === "rain") return "raincoat";
  if (scene === "beach") return "beach";
  // The STEM uniform on school days, Sunday to Thursday.
  if (day < 5 && h < 17) return buddy === "farida" && day % 2 ? "stemSkirt" : "stem";
  if (scene === "snow") return "coat";
  if (day === 5) return "galabeya";
  return "hoodie";
}

/**
 * The next index from a shuffled deck: everything comes up once before anything repeats, and a new round
 * never starts with the one just used. `deck` is { left, last }; returns [index, deck].
 */
export function draw(deck, size, rand = Math.random) {
  let left = (deck?.left || []).filter((i) => i < size);
  if (!left.length) {
    left = Array.from({ length: size }, (_, i) => i);
    for (let i = size - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [left[i], left[j]] = [left[j], left[i]];
    }
    if (size > 1 && left[0] === deck?.last) left.push(left.shift());
  }
  const [next, ...rest] = left;
  return [next, { left: rest, last: next }];
}

const between = ([a, b]) => (a + Math.random() * (b - a)) * 1000;

export class ZakiLife {
  constructor(uid) {
    this.key = `zaki-life:${uid}`;
    this.lang = "en";
    this.buddy = "zaki";
    this.calm = false; // lessons, tasks and forms: he stays in his corner and keeps quiet
    this.body = null; // the component's walking controls: { walk(x), stop(), x(), range() }
    this.queue = [];
    this.timers = {};
    this.subs = new Set();
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(this.key)) || {};
    } catch {
      /* private mode or damaged: defaults */
    }
    this.prefs = { ...DEFAULTS, ...saved };
    this.state = { prefs: this.prefs, reaction: null, say: null, act: null, count: 0, asleep: false, panel: false, tray: false, built: null, ball: 0, ...this.looks(this.prefs) };
  }

  // ---------- state ----------
  subscribe = (fn) => {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  };
  get = () => this.state;
  set(patch) {
    this.state = { ...this.state, ...patch };
    this.subs.forEach((fn) => fn());
  }
  looks(prefs, act = null) {
    const now = new Date();
    const scene = prefs.scene === "auto" ? autoScene(now.getMonth()) : prefs.scene;
    const outfit = act === "pushups" ? "gym" : OUTFITS[this.buddy].includes(prefs.outfit) ? prefs.outfit : autoOutfit(now, scene, this.buddy);
    return { scene, outfit };
  }
  save(patch) {
    this.prefs = { ...this.prefs, ...patch };
    try {
      localStorage.setItem(this.key, JSON.stringify(this.prefs));
    } catch {
      /* private mode: it lasts until the page closes */
    }
    const looks = this.looks(this.prefs, this.state.act);
    this.set({ prefs: this.prefs, ...looks, ...(looks.scene !== this.state.scene && { built: null }) });
  }
  timer(name, fn, ms) {
    clearTimeout(this.timers[name]);
    this.timers[name] = fn && setTimeout(fn, ms);
  }

  /** What the page tells him: language, whether this is a lesson, whether the chat is open, and his legs. */
  configure({ lang, buddy, calm, paused, body }) {
    if ((calm && !this.calm) || (paused && !this.paused)) {
      if (this.state.act !== "focus") this.endAct();
      if (this.state.panel || this.state.asleep) this.set({ panel: false, asleep: false });
      if (!this.state.reaction) this.hush();
    }
    const changed = buddy !== this.buddy;
    Object.assign(this, { lang: lang === "ar" ? "ar" : "en", buddy, calm, paused, body });
    if (changed) this.set(this.looks(this.prefs, this.state.act));
  }

  start() {
    this.plan();
    this.planChat();
    this.timer("break", () => this.breakTime(), 60 * 60_000);
    this.timer("looks", () => this.refresh(), 10 * 60_000);
    this.resumeFocus();
  }
  stop() {
    Object.values(this.timers).forEach(clearTimeout);
    this.timers = {};
    this.queue = [];
    this.state = { ...this.state, reaction: null, say: null, act: null, tray: false };
  }
  refresh() {
    this.save({});
    this.timer("looks", () => this.refresh(), 10 * 60_000);
  }

  // ---------- talking ----------
  text(line, vars = {}) {
    const words = (this.lang === "ar" && this.buddy === "farida" && line.f) || line[this.lang];
    return words.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
  }
  say(line, { ms, mood = "idle", choices = null, vars, then } = {}) {
    const text = this.text(line, vars);
    this.set({ say: { text, mood, choices, id: (this.sayId = (this.sayId || 0) + 1) } });
    this.timer("say", () => {
      this.set({ say: null });
      then?.();
    }, ms || (choices ? 12_000 : 2400 + text.length * 60));
  }
  hush() {
    this.timer("say", null);
    if (this.state.say) this.set({ say: null });
  }
  pick(name, list) {
    const [i, deck] = draw(this.prefs.decks[name], list.length);
    this.save({ decks: { ...this.prefs.decks, [name]: deck } });
    return list[i];
  }
  joke() {
    const [setup, punch] = this.pick("jokes", JOKES);
    this.say(setup, {
      mood: "thinking", ms: 3800,
      then: () => this.say(punch, { mood: "celebrate", then: () => Math.random() < 0.4 && this.say(SAY.joke, { ms: 1500, mood: "happy" }) }),
    });
  }
  ask(question) {
    this.say(question.q, {
      choices: {
        yes: () => (question.yes ? this.say(question.yes, { mood: "happy", ms: question.do ? 1400 : 0, then: () => this.act(question.do) }) : (this.hush(), this.act(question.do))),
        no: () => this.say(question.no, { mood: "idle" }),
      },
    });
  }
  chatter() {
    const { scene } = this.state;
    const r = Math.random();
    if (r < 0.2) return this.joke();
    if (r < 0.4) return this.ask(SCENE_QUESTIONS[scene] && Math.random() < 0.35 ? SCENE_QUESTIONS[scene] : this.pick("questions", QUESTIONS));
    if (r < 0.52) return this.say(this.pick("mood", MOOD_LINES[dayMood(new Date().getHours())]));
    if (r < 0.62 && SCENE_LINES[scene]) return this.say(this.pick("scene", SCENE_LINES[scene]));
    return this.say(this.pick("lines", LINES));
  }
  planChat() {
    this.timer("chat", () => {
      if (this.free()) this.chatter();
      this.planChat();
    }, between(CHAT_GAP[this.prefs.chat] || CHAT_GAP.normal));
  }

  // ---------- reactions to the site always win ----------
  react(r) {
    const spec = REACTIONS[r.name];
    if (!spec) return;
    this.wake();
    const busy = this.state.reaction ? REACTIONS[this.state.reaction.name].rank : 0;
    // The latest small thing replaces an older one; grades and badges each get their moment.
    if (spec.rank > busy || (spec.rank === busy && spec.rank < 3)) this.showReaction(r);
    else this.queue = [...this.queue, r].slice(-3);
  }
  showReaction(r) {
    if (r) {
      if (this.state.act !== "focus" && this.state.act !== "game") this.endAct();
      this.hush();
    }
    this.set({ reaction: r || null });
    this.timer("reaction", r && (() => this.showReaction(this.queue.shift())), r ? REACTIONS[r.name].ms : 0);
  }

  // ---------- doing ----------
  free() {
    const s = this.state;
    return !this.calm && !this.paused && s.prefs.show && !s.reaction && !s.say && !s.act && !s.asleep && !s.panel && !document.hidden;
  }
  plan() {
    const speed = dayMood(new Date().getHours()) === "hyped" ? 0.7 : 1;
    this.timer("plan", () => {
      if (this.free()) this.decide();
      this.plan();
    }, between([7, 16]) * speed);
  }
  decide() {
    const r = Math.random();
    if (r < 0.6) return this.stroll();
    if (r < 0.78) return this.act(["coffee", "laptop", "dance"][Math.floor(Math.random() * 3)]);
    if (r < 0.84) return this.act({ snow: "build", rain: "puddle", beach: Math.random() < 0.5 ? "kick" : "tan" }[this.state.scene] || "pushups");
    return undefined;
  }
  speed() {
    return { sleepy: 45, hungry: 60, hyped: 85, tired: 38 }[dayMood(new Date().getHours())];
  }
  stroll(to) {
    const [min, max] = this.body?.range() || [0, 0];
    if (max - min < 60) return undefined;
    return this.walkTo(to ?? min + Math.random() * (max - min));
  }
  async walkTo(x, speed = this.speed()) {
    if (!this.body) return false;
    this.set({ act: "walk" });
    const arrived = await this.body.walk(x, speed);
    if (this.state.act === "walk") this.set({ act: null });
    return arrived;
  }
  /** Runs an act for `ms`, then `after`, unless something interrupts it. */
  during(act, ms, after) {
    this.set({ act, ...this.looks(this.prefs, act) });
    this.timer("act", () => {
      this.endAct();
      after?.();
    }, ms);
  }
  endAct() {
    this.timer("act", null);
    this.body?.stop();
    if (this.state.act || this.state.tray) this.set({ act: null, tray: false, count: 0, ...this.looks(this.prefs) });
  }
  async act(name) {
    if (!name || this.paused) return;
    this.wake();
    if (this.state.act !== "focus" || name === "focus") this.endAct();
    else return;
    const { scene } = this.state;
    if (name === "joke") this.joke();
    else if (name === "dance") this.during("dance", 5000);
    else if (name === "coffee" || name === "laptop") this.during(name, 9000);
    else if (name === "nap") this.set({ asleep: true });
    else if (name === "pushups") {
      this.during("pushups", 5 * 1100, () => this.say(SAY.pushupsDone, { mood: "happy" }));
      const count = (n) => this.state.act === "pushups" && (this.set({ count: n }), n < 5 && this.timer("count", () => count(n + 1), 1100));
      count(1);
    } else if (name === "feed") {
      this.say(SAY.hungryNow, { mood: "happy" });
      this.set({ act: "wait", tray: true });
      this.timer("act", () => this.endAct(), 30_000);
    } else if (name === "game") {
      this.hush();
      this.set({ act: "game", panel: false });
    } else if (name === "focus") {
      this.save({ focusEnds: Date.now() + FOCUS_MS });
      this.say(SAY.focusOn, { mood: "happy" });
      this.resumeFocus();
    } else if (name === "build" && (scene === "snow" || scene === "beach")) {
      if (this.state.built) return this.smash();
      const [min, max] = this.body?.range() || [0, 0];
      if (!(await this.walkTo(min + Math.random() * Math.max(0, max - min - 100), TRICK_SPEED))) return;
      const x = this.body.x() + 84;
      this.during("build", 4000, () => {
        this.set({ built: { kind: scene === "snow" ? "snowman" : "castle", x } });
        this.say(scene === "snow" ? SAY.snowman : SAY.castle, { mood: "celebrate" });
      });
    } else if (name === "puddle" && scene === "rain") {
      if (await this.walkTo(this.body?.spot() ?? 0, TRICK_SPEED)) this.during("jump", 700, () => (this.set({ splash: Date.now() }), this.say(SAY.splash, { mood: "celebrate", ms: 2000 })));
    } else if (name === "kick" && scene === "beach") {
      if (await this.walkTo(this.body?.spot() ?? 0, TRICK_SPEED)) this.during("jump", 400, () => (this.set({ ball: this.state.ball + 1 }), this.say(SAY.goal, { mood: "celebrate", ms: 2000 })));
    } else if (name === "tan" && scene === "beach") {
      this.during("tan", 12_000);
      this.say(SAY.tan, { mood: "happy" });
    }
  }
  smash() {
    this.set({ built: null });
    this.say(SAY.smash, { mood: "confused", ms: 1800 });
  }

  // ---------- focus ----------
  resumeFocus() {
    const left = this.prefs.focusEnds - Date.now();
    if (left <= 0) {
      if (this.prefs.focusEnds) this.save({ focusEnds: 0 });
      return;
    }
    this.endAct();
    this.set({ act: "focus" });
    this.timer("act", () => {
      this.save({ focusEnds: 0 });
      this.during("dance", 5000);
      this.say(SAY.focusDone, { mood: "celebrate", ms: 5000 });
    }, left);
  }
  stopFocus() {
    this.save({ focusEnds: 0 });
    this.endAct();
    this.say(SAY.focusOff);
  }
  breakTime() {
    if (this.prefs.breaks && this.free()) this.say(SAY.breakTime, { mood: "happy", ms: 9000 });
    this.timer("break", () => this.breakTime(), 60 * 60_000);
  }

  // ---------- the student ----------
  wake() {
    if (this.state.asleep) this.set({ asleep: false });
  }
  /** Nobody has touched the page for a while. */
  doze() {
    if (this.free()) this.set({ asleep: true });
  }
  poke() {
    if (this.state.asleep) {
      this.wake();
      return this.say(SAY.woken, { mood: "confused" });
    }
    if (this.state.act === "focus" || this.state.act === "game" || this.state.reaction) return undefined;
    this.endAct();
    if (this.state.say) return undefined;
    return this.say(SAY.hi, { mood: "hello", ms: 1300, then: () => (Math.random() < 0.65 ? this.ask(this.pick("questions", QUESTIONS)) : this.joke()) });
  }
  grab() {
    this.wake();
    if (this.state.act !== "focus") {
      this.endAct();
      this.set({ act: "held" });
    }
    const chat = () => {
      const line = this.pick("lifted", LIFTED);
      this.say(line, { mood: "shocked", ms: 2600, then: chat }); // keeps talking for as long as he's in the air
    };
    chat();
  }
  /** fell: he dropped from a height, and hits the ground. */
  drop(fell) {
    this.hush();
    const focus = this.state.act === "focus";
    if (fell && !focus) this.during("fallen", 1700);
    else if (!focus) this.endAct();
    this.say(this.pick(fell ? "fell" : "setDown", fell ? FELL : SET_DOWN), { mood: fell ? "shocked" : "happy", ms: fell ? 3200 : 1800 });
  }
  /** The pointer has rested near the bottom of the page: he may come and look. */
  curious(x) {
    if (!this.prefs.follow || !this.free() || Math.random() < 0.5) return;
    this.walkTo(x).then((arrived) => arrived && this.free() && this.say(SAY.looking, { mood: "idle", ms: 2600 }));
  }
  eat(food) {
    const now = Date.now();
    const meals = this.prefs.meals.filter((t) => now - t < FULL_MS);
    this.timer("act", () => this.endAct(), 30_000);
    if (meals.length >= FULL_AFTER) {
      this.endAct();
      return this.say(SAY.full, { mood: "sad" });
    }
    this.save({ meals: [...meals, now] });
    return this.say(food === "🔋" ? SAY.battery : SAY.yum, { mood: "happy", ms: 1800 });
  }
  scored(n) {
    const record = n > this.prefs.best;
    if (record) this.save({ best: n });
    this.endAct();
    this.say(record ? SAY.record : SAY.game, { mood: record ? "celebrate" : "happy", vars: { n, best: this.prefs.best } });
  }
  dress(outfit) {
    this.save({ outfit });
    this.say(SAY.fit, { mood: "happy" });
  }
  note(todo) {
    const done = this.prefs.todo && !todo;
    this.save({ todo: todo.slice(0, 60) });
    this.say(done ? SAY.signDone : SAY.signOn, { mood: done ? "celebrate" : "happy" });
  }
}
