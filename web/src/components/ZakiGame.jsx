import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useI18n } from "../i18n/I18nProvider";
import { Button } from "./ui";

const SECONDS = 30;

/** Catch the batteries: 30 seconds, Zaki follows the pointer or the arrow keys. `body` moves him. */
export default function ZakiGame({ body, onEnd }) {
  const { t } = useI18n();
  const field = useRef(null);
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState(SECONDS);
  const end = useEffectEvent((n) => onEnd(n));

  useEffect(() => {
    const el = field.current;
    const items = [];
    const keys = new Set();
    let caught = 0;
    let time = 0;
    let last = 0;
    let nextDrop = 0.4;
    let frame = 0;
    const move = (e) => body.place(e.clientX - body.width() / 2);
    const key = (e) => {
      if (!/^Arrow(Left|Right)$/.test(e.key)) return;
      e.preventDefault();
      if (e.type === "keydown") keys.add(e.key);
      else keys.delete(e.key);
    };
    const tick = (now) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      time += dt;
      if (time >= SECONDS) return end(caught);
      setLeft(Math.ceil(SECONDS - time));
      const dir = (keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0);
      if (dir) body.place(body.x() + dir * 620 * dt);
      if (time >= nextDrop) {
        nextDrop = time + 0.85 - (time / SECONDS) * 0.4;
        const node = document.createElement("span");
        node.className = "zg-item";
        node.textContent = "🔋";
        el.append(node);
        items.push({ node, x: 20 + Math.random() * (window.innerWidth - 60), y: 70, v: 200 + time * 9 });
      }
      const w = body.width();
      const mouth = window.innerHeight - w * 0.9;
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += it.v * dt;
        it.node.style.transform = `translate(${it.x}px, ${it.y}px)`;
        const hit = it.y > mouth - 24 && it.y < mouth + 40 && Math.abs(it.x + 14 - body.x() - w / 2) < w * 0.55;
        if (hit) setScore(++caught);
        if (hit || it.y > window.innerHeight) {
          it.node.remove();
          items.splice(i, 1);
        }
      }
      frame = requestAnimationFrame(tick);
      return undefined;
    };
    frame = requestAnimationFrame(tick);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerdown", move);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    return () => {
      cancelAnimationFrame(frame);
      items.forEach((it) => it.node.remove());
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", move);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
    };
  }, [body]);

  return (
    <div className="zg-field" ref={field} role="region" aria-label={t("zaki.do.game")}>
      <div className="zg-bar">
        <strong className="num">{t("zaki.game.score", { n: score })}</strong>
        <span className="num" dir="ltr">0:{String(left).padStart(2, "0")}</span>
        <Button variant="secondary" size="sm" onClick={() => onEnd(score)}>{t("zaki.game.stop")}</Button>
      </div>
      <p className="small">{t("zaki.game.hint")}</p>
    </div>
  );
}
