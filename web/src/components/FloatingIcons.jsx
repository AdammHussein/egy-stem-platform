import { useEffect, useRef } from "react";
import "../styles/floating-icons.css";

const icons = [
  "https://ik.imagekit.io/bqpjqxdxd/Website/pngwing.com%20(3).png",
  "https://ik.imagekit.io/bqpjqxdxd/Website/Android_Studio_icon_(2023).svg.png",
  "https://ik.imagekit.io/bqpjqxdxd/Website/code-stable.png",
  "https://ik.imagekit.io/bqpjqxdxd/Website/Android_logo_2019_(stacked).svg.png",
  "https://ik.imagekit.io/bqpjqxdxd/Website/_CITYPNG.COM_HD%20Python%20Logo%20Symbol%20Transparent%20PNG%20-%202000x2000.png",
  "https://ik.imagekit.io/bqpjqxdxd/Website/tinkercad-seeklogo.png",
  "https://ik.imagekit.io/bqpjqxdxd/Website/microbit_logo_icon_248480.png",
];

export default function FloatingIcons() {
  const ref = useRef(null);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (reduce || coarse) return undefined;
    let frame = 0;
    const move = (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        ref.current?.querySelectorAll(".float-icon").forEach((icon, i) => {
          const speed = (i + 1) * 0.25;
          icon.style.translate = `${(e.clientX * speed) / 120}px ${(e.clientY * speed) / 120}px`;
        });
      });
    };
    window.addEventListener("mousemove", move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("mousemove", move);
    };
  }, []);

  return (
    <div className="floating-icons" ref={ref} aria-hidden="true">
      {icons.map((src) => (
        <img key={src} src={src} className="float-icon" alt="" loading="lazy" decoding="async" width="80" height="80" />
      ))}
    </div>
  );
}
