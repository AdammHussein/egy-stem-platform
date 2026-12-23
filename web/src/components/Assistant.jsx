import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { collection, doc, limit, orderBy, query, where } from "firebase/firestore";
import { Flag, Send, X } from "lucide-react";
import { db } from "../firebase/config";
import { errorMessage } from "../firebase/api";
import { askAssistant } from "../lib/assistant";
import { isGeneral } from "../../../shared/logic/assistant.js";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { setAsk } from "../lib/zaki";
import Zaki from "./Zaki";
import { useLive } from "../lib/useFirestore";
import { Button, Notice, Pill } from "./ui";
import config from "../../../shared/assistant.config.json";

/** Floating course assistant. See lib/assistant.js for where answers come from. */
export default function Assistant({ courseId }) {
  const { t, L, locale, assistantName, assistantTagline } = useI18n();
  const { user, profile, isStaff } = useAuth();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgs] = useState([]);
  const [mood, setMood] = useState("hello");
  const listRef = useRef(null);
  const inputRef = useRef(null);

  const needsConsent = !isStaff && profile && profile.ageGroup !== "18+";
  const consent = useLive(needsConsent && open ? doc(db, "consents", user.uid) : null, needsConsent && open ? `consent-${user.uid}` : null);
  const blockedByConsent = needsConsent && !consent.loading && consent.data?.status !== "verified";

  const course = useLive(open ? doc(db, "courses", courseId) : null, open ? `course-${courseId}` : null);
  const history = useLive(
    open && user
      ? query(collection(db, "aiLogs"), where("uid", "==", user.uid), where("courseId", "==", courseId), orderBy("createdAt", "desc"), limit(6))
      : null,
    open && user ? `ailog-${user.uid}-${courseId}` : null
  );

  useEffect(() => {
    if (!history.data || msgs.length) return;
    const past = [...history.data].reverse().flatMap((l) => [
      { role: "me", text: l.question },
      { role: "bot", text: l.answer, flagged: l.flagged, sources: l.sources, general: isGeneral(l) },
    ]);
    setMsgs(past);
  }, [history.data, msgs.length]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  useEffect(() => {
    if (!open) return undefined;
    inputRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Zaki in the corner opens this chat.
  useEffect(() => {
    setAsk({ open, start: () => setOpen(true) });
    return () => setAsk(null);
  }, [open]);

  // A feeling passes; then he just listens.
  useEffect(() => {
    if (!open || mood === "idle" || mood === "thinking") return undefined;
    const timer = setTimeout(() => setMood("idle"), 5000);
    return () => clearTimeout(timer);
  }, [open, mood]);

  const send = async (e) => {
    e.preventDefault();
    const question = q.trim();
    if (!question || busy) return;
    const history = msgs.filter((m) => !m.error).slice(-4).map(({ role, text }) => ({ role, text }));
    setQ("");
    setMsgs((m) => [...m, { role: "me", text: question }]);
    setBusy(true);
    setMood("thinking");
    try {
      const r = await askAssistant({ courseId, courseTitle: L(course.data?.title) || courseId, question, history, locale, ageGroup: profile?.ageGroup, buddy: profile?.buddy });
      setMsgs((m) => [...m, { role: "bot", text: r.answer, flagged: r.flagged, sources: r.sources, general: isGeneral(r) }]);
      setMood(r.flagged ? "confused" : "happy");
    } catch (err) {
      setMsgs((m) => [...m, { role: "bot", text: errorMessage(err, t), error: true }]);
      setMood("sad");
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    if (!isStaff) return null; // ZakiCompanion is the button
    return (
      <Button className="ai-fab" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Zaki head className="fab-zaki" />
        {t("ai.ask")}
      </Button>
    );
  }

  return (
    <section className="ai-panel" role="dialog" aria-modal="false" aria-label={t("ai.ask")}>
      <header className="ai-head">
        <Zaki head mood={mood} className="ai-zaki" />
        <div>
          <strong>{assistantName}</strong>
          <div className="tiny" style={{ color: "var(--on-navy-2)" }}>{assistantTagline}</div>
        </div>
        <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label={t("ai.close")}>
          <X aria-hidden="true" />
        </button>
      </header>

      <div className="ai-msgs" ref={listRef} aria-live="polite">
        <div className="msg bot">{t("ai.intro")}</div>
        {blockedByConsent && (
          <Notice tone="warn" action={<Link className="btn primary sm" to="/consent">{t("consent.bannerCta")}</Link>}>
            {t("consent.banner")}
          </Notice>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.text}
            {m.role === "bot" && (m.flagged || m.general || m.sources?.length > 0) && (
              <div className="meta">
                {m.flagged && <Pill tone="warn" icon={false}><Flag aria-hidden="true" />{t("ai.flagged")}</Pill>}
                {m.general && <Pill>{t("ai.general")}</Pill>}
                {m.sources?.map((s) => <Pill key={s.id}>{t("ai.sources")}: {s.title}</Pill>)}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="msg bot muted">{t("ai.thinking")}</div>}
      </div>

      <div>
        <form className="ai-form" onSubmit={send}>
          <label className="sr-only" htmlFor="ai-q">{t("ai.placeholder")}</label>
          <input
            id="ai-q"
            ref={inputRef}
            className="input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("ai.placeholder")}
            maxLength={config.limits.maxQuestionChars}
            disabled={blockedByConsent}
            autoComplete="off"
          />
          <Button type="submit" aria-label={t("ai.send")} disabled={!q.trim() || blockedByConsent} loading={busy}>
            {!busy && <Send aria-hidden="true" style={{ transform: locale === "ar" ? "scaleX(-1)" : undefined }} />}
          </Button>
        </form>
        <p className="ai-privacy">{t("ai.privacy")}</p>
      </div>
    </section>
  );
}
