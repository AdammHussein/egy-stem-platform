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
    <label className="theme-switch" style={{ position: "relative" }}>
      <input
        type="checkbox"
        className="theme-switch__checkbox"
        aria-label="Dark mode / الوضع الليلي"
        checked={theme === "dark"}
        onChange={handleToggle}
      />

      <div className="theme-switch__container">
        <div className="theme-switch__circle-container">
          <div className="theme-switch__sun-moon-container">
            <div className="theme-switch__moon">
              <span className="theme-switch__spot"></span>
              <span className="theme-switch__spot"></span>
              <span className="theme-switch__spot"></span>
            </div>
          </div>
        </div>

        <div className="theme-switch__clouds"></div>

        <svg
          aria-hidden="true"
          className="theme-switch__stars-container"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 512 512"
          height="100%"
          width="100%"
        >
          <path
            fill="currentColor"
            d="M512 255.1c0 141.4-114.6 256-256 256S0 396.5 0 255.1 114.6-.9 256-.9s256 114.6 256 256z"
          />
        </svg>
      </div>
    </label>
  );
}

export default ThemeToggle;
