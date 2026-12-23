import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { isEnrollmentActive } from "../lib/data";
import { useLive } from "../lib/useFirestore";
import { checkBadges } from "../lib/useMyBadges";
import { REACTIONS, getAsk, gradeReaction, noteProgress, onAsk, onReact, react } from "../lib/zaki";
import Zaki from "./Zaki";

const SLEEP_AFTER_MS = 90_000;
const EARNS_POINTS = new Set(["submitted", "submittedLate", "sessionDone"]);
let greeted = false; // once per visit

/** Zaki in the corner of the student's pages. Reacts to what happens there; on a course page he opens the chat. */
export default function ZakiCompanion() {
  const { user, isStaff } = useAuth();
  const { pathname } = useLocation();
  // The home page has its own big Zaki; staff pages and forms stay clear.
  if (!user || isStaff || /^\/($|login|register|teach|admin)/.test(pathname)) return null;
  return <Companion key={user.uid} uid={user.uid} watching={pathname.startsWith("/watch/")} />;
}

function Companion({ uid, watching }) {
  const { t, L } = useI18n();
  const { profile } = useAuth();
  const ask = useSyncExternalStore(onAsk, getAsk);
  const [now, setNow] = useState(null); // { name, vars }
  const [asleep, setAsleep] = useState(false);
  const queue = useRef([]);
  const current = useRef(null);

  const show = useCallback((r) => {
    current.current = r;
    setNow(r);
  }, []);

  useEffect(
    () =>
      onReact((r) => {
        if (!REACTIONS[r.name]) return;
        setAsleep(false);
        const busy = current.current;
        const rank = REACTIONS[r.name].rank;
        const busyRank = busy ? REACTIONS[busy.name].rank : 0;
        // The latest small thing replaces an older one; grades and badges each get their moment.
        if (rank > busyRank || (rank === busyRank && rank < 3)) show(r);
        else queue.current = [...queue.current, r].slice(-3);
      }),
    [show]
  );

  useEffect(() => {
    if (!now) return undefined;
    const timer = setTimeout(() => show(queue.current.shift() || null), REACTIONS[now.name].ms);
    return () => clearTimeout(timer);
  }, [now, show]);

  useEffect(() => {
    if (greeted || !profile) return;
    greeted = true;
    react("hello", { name: profile.name?.split(" ")[0] || "" });
  }, [profile]);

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

  // He dozes off when nobody is there, but not next to a lecture: watching is not being away.
  useEffect(() => {
    if (watching) return undefined;
    let timer;
    const wake = () => {
      setAsleep(false);
      clearTimeout(timer);
      timer = setTimeout(() => setAsleep(true), SLEEP_AFTER_MS);
    };
    wake();
    const events = ["pointermove", "pointerdown", "keydown", "scroll"];
    events.forEach((e) => window.addEventListener(e, wake, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, wake));
    };
  }, [watching]);

  if (ask?.open) return null; // he's in the chat header
  const vars = now?.vars && { ...now.vars, badge: L(now.vars.badge) };
  return (
    <div className="zk-companion">
      <div role="status">{now && <p key={now.name} className="zk-bubble">{t(`zaki.${now.name}`, vars)}</p>}</div>
      <button type="button" className="zk-btn" onClick={() => (ask ? ask.start() : react("tip"))} aria-haspopup={ask ? "dialog" : undefined} aria-label={ask ? undefined : t("zaki.name")}>
        <Zaki mood={now ? REACTIONS[now.name].mood : asleep && !watching ? "sleeping" : "idle"} />
        {ask && <span className="zk-ask">{t("ai.ask")}</span>}
      </button>
    </div>
  );
}
