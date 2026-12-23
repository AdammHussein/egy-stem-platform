import { useCallback, useEffect, useRef, useState } from "react";

const MIN = 60_000;
export const ASK_AFTER_MIN = [17, 25]; // a random moment, so nobody can wait for it by the clock
export const ANSWER_MIN = 5;
const off = { asking: false, paused: false };

/**
 * "Charge the robot": now and then during a live class the student's robot runs low and asks for one press.
 * After ANSWER_MIN without it, `paused` stops the attendance minutes until the student presses.
 * counts.current = { asked, answered } since the page opened.
 */
export function useCharge(active) {
  const [state, setState] = useState(off);
  const counts = useRef({ asked: 0, answered: 0 });
  const timer = useRef(null);

  const plan = useCallback(() => {
    clearTimeout(timer.current);
    const [a, b] = ASK_AFTER_MIN;
    timer.current = setTimeout(() => {
      counts.current.asked += 1;
      setState({ asking: true, paused: false });
      timer.current = setTimeout(() => setState({ asking: true, paused: true }), ANSWER_MIN * MIN);
    }, (a + Math.random() * (b - a)) * MIN);
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    plan();
    return () => {
      clearTimeout(timer.current);
      setState(off);
    };
  }, [active, plan]);

  const charge = useCallback(() => {
    counts.current.answered += 1;
    setState(off);
    plan();
  }, [plan]);
  return { ...state, charge, counts };
}
