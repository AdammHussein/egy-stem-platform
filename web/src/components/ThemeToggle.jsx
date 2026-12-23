import { useEffect, useState } from "react";
import "../styles/themeToggle.css";

function ThemeToggle() {
  const [theme, setTheme] = useState(
    localStorage.getItem("theme") || "light"
  );

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  // The top bar and the phone menu each hold a switch: keep them showing the same thing.
  useEffect(() => {
    const sync = (e) => setTheme(e.detail);
    window.addEventListener("egy:theme", sync);
    return () => window.removeEventListener("egy:theme", sync);
  }, []);

  const handleToggle = () => {
    window.dispatchEvent(new CustomEvent("egy:theme", { detail: theme === "light" ? "dark" : "light" }));
  };

  return (
    <label className="theme-switch">
      <input
        type="checkbox"
        aria-label="Dark mode / الوضع الليلي"
        checked={theme === "dark"}
        onChange={handleToggle}
      />
      <svg className="board-art" viewBox="0 0 68 34" aria-hidden="true">
        <rect className="track" x="0.5" y="0.5" width="67" height="33" rx="16.5" />
        <path className="trace" d="M15 17H53M27 17l4-7h6M41 17l-4 7h-6" />
        <circle className="pad" cx="38" cy="10" r="1.8" />
        <circle className="pad" cx="30" cy="24" r="1.8" />
        <circle className="led off" cx="16" cy="17" r="5" />
        <circle className="halo" cx="52" cy="17" r="9" />
        <circle className="led" cx="52" cy="17" r="5" />
        <g className="bot">
          <rect className="shell" x="3.5" y="13" width="27" height="8" rx="3" />
          <rect className="shell" x="6" y="6" width="22" height="22" rx="8" />
          <rect className="visor" x="8.5" y="11" width="17" height="12" rx="5" />
          <ellipse className="eye" cx="13.5" cy="17" rx="1.7" ry="2.4" />
          <ellipse className="eye" cx="20.5" cy="17" rx="1.7" ry="2.4" />
          <path className="lid" d="M11.7 16.6q1.8 2 3.6 0M18.7 16.6q1.8 2 3.6 0" />
        </g>
      </svg>
    </label>
  );
}

export default ThemeToggle;
