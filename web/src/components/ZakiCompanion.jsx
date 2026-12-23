import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { isEnrollmentActive, toMillis } from "../lib/data";
import { useLive } from "../lib/useFirestore";
import { useNow } from "../lib/useNow";
import { checkBadges } from "../lib/useMyBadges";
import { REACTIONS, getAsk, gradeReaction, nextDeadline, noteProgress, onAsk, onReact, react, setControls } from "../lib/zaki";
import { FOODS, ZakiLife } from "../lib/zakiLife";
import { blip } from "../lib/blip";
import { setBuddy, useBuddy } from "../lib/buddy";
import { saveBuddy } from "../firebase/api";
import BuddyPicker from "./BuddyPicker";
import { Button } from "./ui";
import Zaki from "./Zaki";
import ZakiScene, { scenePoint } from "./ZakiScene";

const ZakiPanel = lazy(() => import("./ZakiPanel"));
const ZakiGame = lazy(() => import("./ZakiGame"));

const SLEEP_AFTER_MS = 90_000;
const EARNS_POINTS = new Set(["submitted", "submittedLate", "sessionDone"]);
const ACT_MOOD = { held: "shocked", fallen: "shocked", dance: "celebrate", coffee: "happy", wait: "happy", build: "thinking", jump: "celebrate", tan: "happy", game: "happy" };
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let greeted = false; // once per visit

/** Zaki on the student's pages: he walks along the bottom, reacts to what happens, and opens the course chat. */
export default function ZakiCompanion() {
  const { user, role } = useAuth();
  const { pathname } = useLocation();
  // The home page has its own big Zaki; staff pages and forms stay clear.
  if (!user || role !== "student" || /^\/($|login|register|reset-password|my-info|consent)/.test(pathname)) return null;
  // Lessons, tasks and forms are for concentrating: he stays in his corner.
  return <Companion key={user.uid} uid={user.uid} calm={/^\/(watch|tasks|consent|join-team|feedback)/.test(pathname)} />;
}

/** A task or quiz that closes within a day and isn't handed in: he's shocked, once a day for each. */
async function checkDeadlines(uid) {
  const read = (name, ...filters) => getDocs(query(collection(db, name), ...filters)).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })));
  const mine = where("uid", "==", uid);
  const courses = (await read("enrollments", mine)).filter((e) => isEnrollmentActive(e)).map((e) => e.courseId);
  const [submissions, tries, ...lists] = await Promise.all([
    read("submissions", mine), read("quizAttempts", mine),
    ...courses.flatMap((c) => [read("tasks", where("courseId", "==", c)), read("quizzes", where("courseId", "==", c), where("published", "==", true))]),
  ]);
  const done = new Set([...submissions.map((s) => s.taskId), ...tries.map((a) => a.quizId)]);
  const items = lists.flat().map((x) => ({ id: x.id, title: x.title, dueAt: toMillis(x.dueAt), done: done.has(x.id) }));
  const key = `zaki-due:${uid}`;
  let told = {};
  try {
    told = JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    /* private mode or damaged: he may say it again */
  }
  const day = new Date().toDateString();
  const next = nextDeadline(items, told, Date.now(), day);
  if (!next) return;
  react("deadline", { task: next.title, hours: Math.max(1, Math.round((next.dueAt - Date.now()) / 3_600_000)) });
  try {
    localStorage.setItem(key, JSON.stringify({ ...Object.fromEntries(Object.entries(told).filter(([, d]) => d === day)), [next.id]: day }));
  } catch {
    /* private mode */
  }
}

/** Everything that happens to the student on the site, as reactions. */
function useSiteEvents(uid, calm) {
  const { profile } = useAuth();
  const free = !calm && Boolean(profile?.buddy); // not in a lesson, and a helper is chosen
  useEffect(() => {
    if (greeted || !profile) return;
    greeted = true;
    react("hello", { name: profile.name?.split(" ")[0] || "" });
  }, [profile]);

  useEffect(() => {
    if (!free) return undefined;
    const timer = setTimeout(() => checkDeadlines(uid).catch(() => {}), 6000); // after he has said hello
    return () => clearTimeout(timer);
  }, [uid, free]);

  // New published grades arrive live, wherever the student is.
  const grades = useLive(query(collection(db, "grades"), where("uid", "==", uid), where("published", "==", true)), `zaki-grades-${uid}`);
  useEffect(() => {
    if (!grades.data) return;
    for (const g of noteProgress(uid, { grades: grades.data }).newGrades.slice(0, 2)) {
      react(gradeReaction(g), { score: g.score, max: g.maxScore, task: g.taskTitle || "" });
    }
  }, [grades.data, uid]);

  // Points are worked out from the student's records, so look again after something that can earn them.
  useEffect(() => {
    const check = async () => {
      const enr = await getDocs(query(collection(db, "enrollments"), where("uid", "==", uid)));
      await checkBadges(uid, enr.docs.map((d) => d.data()).filter((e) => isEnrollmentActive(e)).map((e) => e.courseId));
    };
    let timer;
    const off = onReact(({ name }) => {
      if (!EARNS_POINTS.has(name)) return;
      clearTimeout(timer);
      timer = setTimeout(() => check().catch(() => {}), 1200);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [uid]);

  useEffect(() => {
    const off = () => react("offline");
    const on = () => react("online");
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
    };
  }, []);
}

/** Walking, dragging and falling. The browser animates each trip; nothing runs in between. */
function createBody(scene) {
  let el = null;
  let x = null;
  let trip = null;
  const w = () => el?.offsetWidth || 84;
  const rtl = () => document.documentElement.dir === "rtl";
  const edges = () => [8, Math.max(8, document.documentElement.clientWidth - w() - 8)];
  const home = () => edges()[rtl() ? 0 : 1];
  const put = (nx, y = 0) => {
    const [min, max] = edges();
    x = Math.max(min, Math.min(max, nx));
    if (!el) return;
    el.style.transform = `translate(${x}px, ${y}px)`;
    el.dataset.side = x + w() / 2 < document.documentElement.clientWidth / 2 ? "l" : "r";
  };
  const stop = () => {
    if (!trip) return;
    const { anim, done } = trip;
    trip = null;
    const now = el && new DOMMatrixReadOnly(getComputedStyle(el).transform).m41;
    anim.cancel();
    if (now) put(now);
    done(false);
  };
  return {
    /** Ref callback: he keeps his place when the page redraws. */
    attach: (node) => {
      el = node;
      if (node) put(x ?? home());
    },
    el: () => el,
    width: w,
    x: () => x ?? home(),
    range: () => (still() ? [home(), home()] : edges()),
    spot: () => scenePoint(scene().scene, scene().ball) - w(),
    place: (nx, y) => put(nx, y),
    home: () => put(home()),
    stop,
    walk(target, speed) {
      stop();
      if (!el) return Promise.resolve(false);
      const [min, max] = edges();
      const to = Math.max(min, Math.min(max, target));
      const from = x ?? home();
      if (still() || Math.abs(to - from) < 4) {
        put(to);
        return Promise.resolve(true);
      }
      el.dataset.dir = to > from ? "r" : "l";
      return new Promise((done) => {
        const anim = el.animate([{ transform: `translate(${from}px, 0)` }, { transform: `translate(${to}px, 0)` }], { duration: (Math.abs(to - from) / speed) * 1000 });
        trip = { anim, done };
        anim.onfinish = () => {
          trip = null;
          put(to);
          done(true);
        };
      });
    },
    fall(y, done) {
      put(x);
      if (still() || y > -8) return done(false);
      el.animate([{ transform: `translate(${x}px, ${y}px)`, easing: "ease-in" }, { transform: `translate(${x}px, 0)`, offset: 0.75, easing: "ease-out" }, { transform: `translate(${x}px, -12px)`, offset: 0.87, easing: "ease-in" }, { transform: `translate(${x}px, 0)` }], { duration: 260 + Math.sqrt(-y) * 22 });
      // He lands before the small bounces end, so the squash starts as he touches the ground.
      setTimeout(() => done(y < -60), (260 + Math.sqrt(-y) * 22) * 0.72);
      return undefined;
    },
  };
}

/** A line that types itself out. Screen readers get it whole. */
function Typed({ text, sound }) {
  const [n, setN] = useState(() => (still() ? text.length : 0));
  useEffect(() => {
    if (n >= text.length) return undefined;
    const timer = setTimeout(() => {
      if (sound && n % 3 === 0) blip();
      setN((v) => v + 1);
    }, 24);
    return () => clearTimeout(timer);
  }, [n, text, sound]);
  return (
    <span className="zk-typed">
      <span>{text}</span>
      <span aria-hidden="true">{text.slice(0, n)}</span>
    </span>
  );
}

function Countdown({ until }) {
  const left = Math.max(0, Math.ceil((until - useNow(1000)) / 1000));
  return <span className="num" dir="ltr">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>;
}

function Welcome({ uid }) {
  const { t } = useI18n();
  const { buddy } = useBuddy();
  const [pick, setPick] = useState(null);
  return (
    <div className="zp zk-welcome" role="dialog" aria-label={t("buddy.title")}>
      <strong>{t("buddy.title")}</strong>
      <BuddyPicker value={pick} onChange={(v) => { setPick(v); setBuddy(v); }} />
      <Button disabled={!pick} onClick={() => saveBuddy(uid, buddy)}>{t("buddy.start")}</Button>
    </div>
  );
}

function Companion({ uid, calm }) {
  const { t, L, locale: lang } = useI18n();
  const { profile } = useAuth();
  const { buddy } = useBuddy();
  const ask = useSyncExternalStore(onAsk, getAsk);
  const [life] = useState(() => new ZakiLife(uid));
  const state = useSyncExternalStore(life.subscribe, life.get);
  const [body] = useState(() => createBody(life.get));
  const { attach } = body;
  const drag = useRef(null);
  const paused = !!ask?.open; // he's in the chat header
  const { prefs, reaction, say, act } = state;
  const scene = calm || !prefs.show ? "off" : state.scene;
  useSiteEvents(uid, calm);

  useEffect(() => {
    life.start();
    if (import.meta.env.DEV) window.zakiLife = life; // try things from the console while developing
    const off = onReact((r) => life.react(r));
    return () => {
      off();
      life.stop();
    };
  }, [life]);

  // Someone who hasn't picked a robot yet is asked that first.
  const ready = !calm && Boolean(profile?.buddy);
  useEffect(() => {
    if (!ready) return undefined;
    setControls(() => {
      life.save({ show: true });
      life.set({ panel: true });
    });
    return () => setControls(null);
  }, [life, ready]);

  useEffect(() => life.configure({ lang, buddy, calm, paused, body }), [life, lang, buddy, calm, paused, body]);

  // Back to his corner when a lesson opens, the language flips, or he returns from the chat.
  useEffect(() => {
    body.stop();
    body.home();
  }, [body, calm, paused, lang, prefs.show]);

  useEffect(() => {
    const fit = () => body.place(body.x());
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [body]);

  // Dozing off when nobody is there, and noticing a mouse that rests near the bottom of the page.
  useEffect(() => {
    let nap;
    let rest;
    const seen = (e) => {
      if (life.get().asleep && e?.type !== "scroll") life.wake();
      clearTimeout(nap);
      nap = setTimeout(() => life.doze(), SLEEP_AFTER_MS);
      clearTimeout(rest);
      if (e?.type === "pointermove" && e.pointerType === "mouse" && e.clientY > window.innerHeight - 150) {
        rest = setTimeout(() => life.curious(e.clientX - body.width() / 2), 4000);
      }
    };
    seen();
    const events = ["pointermove", "pointerdown", "keydown", "scroll"];
    events.forEach((e) => window.addEventListener(e, seen, { passive: true }));
    return () => {
      clearTimeout(nap);
      clearTimeout(rest);
      events.forEach((e) => window.removeEventListener(e, seen));
    };
  }, [life, body]);

  const down = (e) => {
    if (e.button || act === "game") return;
    const now = new DOMMatrixReadOnly(getComputedStyle(body.el()).transform);
    drag.current = { px: e.clientX, py: e.clientY, x: now.m41, y: 0, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d || d.dropped) return;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    if (!d.moved) {
      d.moved = true;
      life.grab();
    }
    d.y = Math.min(0, dy);
    body.place(d.x + dx, d.y);
  };
  const up = () => {
    const d = drag.current;
    if (!d?.moved || d.dropped) return;
    d.dropped = true;
    body.fall(d.y, (fell) => life.drop(fell));
  };
  const click = () => {
    const dragged = drag.current?.moved;
    drag.current = null;
    if (dragged) return;
    if (calm && ask) ask.start();
    else life.poke();
  };
  const feed = (e, food) => {
    const from = e.currentTarget.getBoundingClientRect();
    const to = body.el().querySelector(".zaki").getBoundingClientRect();
    if (still()) return life.eat(food);
    const node = document.createElement("span");
    node.className = "zk-toss";
    node.textContent = food;
    document.body.append(node);
    const at = (px, py, s) => `translate(${px}px, ${py}px) scale(${s})`;
    const end = [to.x + to.width / 2 - 14, to.y + to.height * 0.34];
    node.animate([
      { transform: at(from.x, from.y, 1), easing: "ease-out" },
      { transform: at((from.x + end[0]) / 2, Math.min(from.y, end[1]) - 60, 1.1), easing: "ease-in" },
      { transform: at(end[0], end[1], 0.4) },
    ], { duration: 520 }).onfinish = () => {
      node.remove();
      life.eat(food);
    };
    return undefined;
  };

  if (paused) return null;
  // Accounts from before Farida: they pick once.
  if (profile && !profile.buddy && !calm) return <Welcome uid={uid} />;
  if (!prefs.show) {
    return (
      <button type="button" className="zk-back" onClick={() => life.save({ show: true })} aria-label={t("zaki.show")}>
        <Zaki head />
      </button>
    );
  }
  const vars = reaction?.vars && { ...reaction.vars, badge: L(reaction.vars.badge) };
  const words = reaction ? t(`zaki.${reaction.name}`, vars) : act === "pushups" ? String(state.count || "") : say?.text;
  const mood = reaction ? REACTIONS[reaction.name].mood : say ? say.mood : state.asleep && !calm ? "sleeping" : ACT_MOOD[act] || "idle";
  const held = act === "coffee" ? "coffee" : act === "laptop" || act === "focus" ? "laptop" : scene === "rain" && (!act || act === "walk") && mood === "idle" ? "umbrella" : null;
  const sign = act === "focus" ? <Countdown until={prefs.focusEnds} /> : prefs.todo;

  return (
    <>
      <ZakiScene scene={scene} built={scene === "off" ? null : state.built} ball={state.ball} splash={state.splash} onSmash={() => life.smash()} />
      {act === "game" && <Suspense fallback={null}><ZakiGame body={body} onEnd={(n) => life.scored(n)} /></Suspense>}
      {state.panel && <Suspense fallback={null}><ZakiPanel life={life} state={state} onClose={() => life.set({ panel: false })} /></Suspense>}
      <div className="zk-companion" ref={attach}>
        <div className="zk-above">
          <div role="status">
            {words && !state.panel && (
              <p key={reaction ? reaction.name : say?.id || "count"} className="zk-bubble"><Typed text={words} sound={prefs.sound} /></p>
            )}
          </div>
          {!reaction && say?.choices && (
            <div className="zk-choices">
              <button type="button" onClick={say.choices.yes}>{t("zaki.yes")}</button>
              <button type="button" onClick={say.choices.no}>{t("zaki.no")}</button>
            </div>
          )}
          {state.tray && !reaction && (
            <div className="zk-tray" role="group" aria-label={t("zaki.do.feed")}>
              {FOODS.map((food) => <button key={food} type="button" onClick={(e) => feed(e, food)}>{food}</button>)}
            </div>
          )}
          {sign && !words && !state.asleep && act !== "game" && (
            <div className="zk-sign">
              <span>{sign}</span>
              <button type="button" onClick={() => (act === "focus" ? life.stopFocus() : life.note(""))}>{t(act === "focus" ? "zaki.game.stop" : "zaki.done")}</button>
            </div>
          )}
        </div>
        <button
          type="button" className="zk-btn" data-act={act || undefined}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={click}
          aria-label={calm && ask ? t("ai.ask") : t("zaki.name")}
        >
          <Zaki mood={mood} outfit={state.outfit} held={held} dizzy={act === "fallen"} />
        </button>
        {ask && act !== "game" && (
          <div className="zk-tools">
            <button type="button" className="zk-ask" onClick={ask.start} aria-haspopup="dialog">{t("ai.ask")}</button>
          </div>
        )}
      </div>
    </>
  );
}
