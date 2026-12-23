/* eslint-disable react-refresh/only-export-components */
import { useEffect, useRef } from "react";
import { useI18n } from "../i18n/I18nProvider";

/** Where the puddle and the ball are, in viewport pixels. The ball swaps sides with every kick. */
export const scenePoint = (scene, ball) => window.innerWidth * (scene === "beach" ? [0.42, 0.66][ball % 2] : 0.45);

/**
 * Snow, rain or a beach around the page. The sky sits behind the page's cards, so nothing covers the text,
 * and it is all CSS animation: no script runs while it falls.
 */
export default function ZakiScene({ scene, built, ball, splash, onSmash }) {
  const { t } = useI18n();
  const ballRef = useRef(null);
  useEffect(() => {
    if (!ball || !ballRef.current?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const from = scenePoint("beach", ball - 1) - scenePoint("beach", ball);
    const turn = from < 0 ? 720 : -720;
    ballRef.current.animate(
      [0, 0.25, 0.5, 0.65, 0.8, 0.9, 1].map((p, i) => ({
        offset: p,
        transform: `translate(${from * (1 - p)}px, ${[0, -130, 0, -56, 0, -18, 0][i]}px) rotate(${turn * (p - 1)}deg)`,
        easing: i % 2 ? "ease-in" : "ease-out",
      })),
      { duration: 1700 }
    );
  }, [ball]);

  if (scene === "off") return null;
  return (
    <>
      <div className={`zs-sky zs-${scene}`} aria-hidden="true">
        {scene === "snow" && <><i /><i /></>}
        {scene === "rain" && <div><i /><i /></div>}
        {scene === "beach" && (
          <svg className="zs-sun" viewBox="0 0 100 100">
            <g className="zs-rays" stroke="#f0b92d" strokeWidth="5" strokeLinecap="round">
              {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M50 6v10" transform={`rotate(${a} 50 50)`} />)}
            </g>
            <circle cx="50" cy="50" r="24" fill="#f7cf5c" />
          </svg>
        )}
      </div>
      <div className={`zs-floor zs-${scene}`}>
        {scene === "snow" && <svg className="zs-pile" viewBox="0 0 1200 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0 20V9q70-9 150-3t160 0 170 1 150-4 170 4 160-3 240 1v15z" /></svg>}
        {scene === "rain" && (
          <div className="zs-puddle" style={{ left: scenePoint("rain") }} aria-hidden="true">
            <i /><i />
            {splash && <span key={splash} className="zs-splash">{[-60, -30, 0, 30, 60].map((a) => <b key={a} style={{ "--a": `${a}deg` }} />)}</span>}
          </div>
        )}
        {scene === "beach" && (
          <>
            <div className="zs-sand" aria-hidden="true" />
            <div className="zs-ball" style={{ left: scenePoint("beach", ball) }} aria-hidden="true">
              <svg ref={ballRef} viewBox="0 0 40 40"><circle cx="20" cy="20" r="19" fill="#fff" stroke="#a9bbcf" /><path d="M20 1q14 19 0 38Q6 20 20 1z" fill="#c8283c" /><path d="M2 14q9 6 10 6T2 26a19 19 0 0 1 0-12zM38 14q-9 6-10 6t10 6a19 19 0 0 0 0-12z" fill="#2c8fe0" /></svg>
            </div>
          </>
        )}
        {built && (
          <button type="button" className="zs-built" style={{ left: Math.min(built.x, window.innerWidth - 80) }} onClick={onSmash} aria-label={t("zaki.smash")}>
            {built.kind === "snowman" ? (
              <svg viewBox="0 0 80 110">
                <g fill="#fff" stroke="#a9bbcf" strokeWidth="1.5"><circle cx="40" cy="84" r="25" /><circle cx="40" cy="50" r="19" /><circle cx="40" cy="24" r="14" /></g>
                <path d="M22 48L4 36M58 48l18-12" stroke="#7a5410" strokeWidth="3.5" strokeLinecap="round" /><path d="M40 25l16 4-16 3z" fill="#e8773a" />
                <g fill="#24344f"><circle cx="35" cy="21" r="2.2" /><circle cx="45" cy="21" r="2.2" /><circle cx="40" cy="46" r="2.4" /><circle cx="40" cy="56" r="2.4" /><path d="M26 12h28v-3H48V-3H32V9h-6z" /></g>
              </svg>
            ) : (
              <svg viewBox="0 0 80 110"><path d="M6 108V72h6v-8h8v8h6V50h6v-8h6v8h4v-8h6v8h6v22h6v-8h8v8h6v36z" fill="#e3c388" stroke="#c39f5c" strokeWidth="1.5" /><path d="M32 108V92a8 8 0 0 1 16 0v16z" fill="#a07f42" /><path d="M40 42V18l18 7-18 7" fill="#c8283c" stroke="#7a5410" strokeWidth="2.5" /></svg>
            )}
          </button>
        )}
      </div>
    </>
  );
}
