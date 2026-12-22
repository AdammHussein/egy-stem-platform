import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { strings } from "./strings";
import assistantConfig from "../../../shared/assistant.config.json";

const I18nContext = createContext(null);

// English unless this visitor picked Arabic. Saved only when they choose (also read in index.html).
const LANG_KEY = "lang";

function initialLocale() {
  try {
    return localStorage.getItem(LANG_KEY) === "ar" ? "ar" : "en";
  } catch {
    return "en";
  }
}

export function I18nProvider({ children }) {
  const [locale, setLocaleState] = useState(initialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);

  const setLocale = useCallback((next) => {
    setLocaleState(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      /* private mode */
    }
  }, []);

  const assistantName = assistantConfig.name[locale] || assistantConfig.name.en;

  const t = useCallback(
    (key, vars = {}) => {
      const raw = strings[locale]?.[key] ?? strings.en[key] ?? key;
      return raw.replace(/\{(\w+)\}/g, (_, k) => (k === "assistant" ? assistantName : vars[k] ?? `{${k}}`));
    },
    [locale, assistantName]
  );

  /** Picks the right language from a { en, ar } map (or returns a plain string). */
  const L = useCallback(
    (v) => (v && typeof v === "object" ? v[locale] || v.en || v.ar || "" : v || ""),
    [locale]
  );

  const fmtDate = useCallback(
    (d, opts = { dateStyle: "medium", timeStyle: "short" }) => {
      if (!d) return "";
      const date = d.toDate ? d.toDate() : d instanceof Date ? d : new Date(d);
      return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { timeZone: "Africa/Cairo", ...opts }).format(date);
    },
    [locale]
  );

  const value = useMemo(
    () => ({ locale, setLocale, t, L, fmtDate, assistantName, dir: locale === "ar" ? "rtl" : "ltr" }),
    [locale, setLocale, t, L, fmtDate, assistantName]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n() {
  return useContext(I18nContext);
}
