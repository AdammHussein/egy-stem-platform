/* eslint-disable react-refresh/only-export-components */
import { Link } from "react-router-dom";
import { createContext, useCallback, useContext, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle } from "lucide-react";
import { useI18n } from "../i18n/I18nProvider";

export function Button({ variant = "primary", size, block, loading, children, className = "", ...rest }) {
  const cls = ["btn", variant, size, block && "block", className].filter(Boolean).join(" ");
  return (
    <button className={cls} disabled={loading || rest.disabled} aria-busy={loading || undefined} {...rest}>
      {loading && <Loader2 className="spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children, className = "" }) {
  return (
    <label className={`field ${className}`}>
      <span>{label}</span>
      {children}
      {hint && !error && <small className="hint">{hint}</small>}
      {error && <small className="err" role="alert">{error}</small>}
    </label>
  );
}

const PILL_ICONS = { ok: CheckCircle2, warn: AlertTriangle, bad: XCircle };
export function Pill({ tone = "", icon = true, children }) {
  const Icon = icon && PILL_ICONS[tone];
  return (
    <span className={`pill ${tone}`}>
      {Icon && <Icon aria-hidden="true" />}
      {children}
    </span>
  );
}

const NOTICE_ICONS = { info: Info, warn: AlertTriangle, bad: XCircle, ok: CheckCircle2 };
export function Notice({ tone = "info", children, action }) {
  const Icon = NOTICE_ICONS[tone] || Info;
  return (
    <div className={`notice ${tone === "info" ? "" : tone}`} role={tone === "bad" ? "alert" : "status"}>
      <Icon aria-hidden="true" />
      <div className="grow">{children}</div>
      {action}
    </div>
  );
}

export function Empty({ icon: Icon, children, action }) {
  return (
    <div className="empty">
      {Icon && <Icon aria-hidden="true" />}
      <p>{children}</p>
      {action}
    </div>
  );
}

export function Skeleton({ h = 20, w = "100%", style }) {
  return <div className="skeleton" style={{ height: h, width: w, ...style }} aria-hidden="true" />;
}

export function PageSkeleton() {
  const { t } = useI18n();
  return (
    <div className="container page stack" aria-busy="true">
      <span className="sr-only">{t("common.loading")}</span>
      <Skeleton h={32} w="40%" />
      <Skeleton h={18} w="70%" />
      <Skeleton h={160} />
      <Skeleton h={160} />
    </div>
  );
}

export function Tabs({ tabs, value, onChange, label }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map(({ id, label: l, icon: Icon, count }) => (
        <button key={id} role="tab" type="button" aria-selected={value === id} onClick={() => onChange(id)}>
          {Icon && <Icon aria-hidden="true" />}
          {l}
          {count > 0 && <span className="count num">{count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Progress({ value, label }) {
  const v = Math.max(0, Math.min(100, Math.round(value || 0)));
  return (
    <div className="progress" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <span style={{ width: `${v}%` }} />
    </div>
  );
}

/** A course as a circuit trace: one node per session ("watched", "progress" or "none"). */
/** One lamp per session on a wire: lit when watched. `items`: [{ state, title, to, onClick }]; those with `to` open the session. */
export function Nodes({ items, label }) {
  return (
    <ol className="nodes" aria-label={label}>
      {items.map((s, i) => {
        const Lamp = s.to ? Link : "span";
        return (
          <li key={i} className={s.state === "progress" ? "progress-now" : s.state}>
            <Lamp className="lamp num" data-tip={s.title} aria-label={`${i + 1}. ${s.title}`} {...(s.to && { to: s.to, onClick: s.onClick })}>{i + 1}</Lamp>
          </li>
        );
      })}
    </ol>
  );
}

const ToastContext = createContext(() => {});
export function ToastProvider({ children }) {
  const [msg, setMsg] = useState(null);
  const timer = useRef(null);
  const show = useCallback((m) => {
    if (!m) return;
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 3200);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {msg && <div className="toast" role="status" aria-live="polite">{msg}</div>}
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);
