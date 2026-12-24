import { useEffect, useRef, useState } from "react";
import { Send, X } from "lucide-react";
import { errorMessage } from "../firebase/api";
import { useI18n } from "../i18n/I18nProvider";
import { askForMentor } from "../lib/assistant";
import { alerts } from "../../../shared/logic/mentor.js";
import RemindButton from "./RemindButton";
import Zaki from "./Zaki";
import { Button } from "./ui";
import config from "../../../shared/assistant.config.json";

const SHOWN = 6;

/** The mentor's assistant: says what waits for them, and answers about their students. onOpen(student) shows one on the page. */
export default function MentorAssistant({ students, now, onOpen }) {
  const { t, locale, assistantName } = useI18n();
  const [open, setOpen] = useState(false);
  const [tip, setTip] = useState(true);
  const [q, setQ] = useState("");
  const [msgs, setMsgs] = useState([]);
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const todo = alerts(students);
  const count = todo.toGrade.length + todo.late.length;
  const summary = ["toGrade", "late", "absent"].filter((k) => todo[k].length).map((k) => t(`mentor.ai.${k}`, { n: todo[k].length })).join(t("common.comma"));

  useEffect(() => {
    listRef.current?.scrollTo({ top: msgs.length ? listRef.current.scrollHeight : 0, behavior: "smooth" });
  }, [msgs, busy]);
  useEffect(() => {
    if (!open) return undefined;
    inputRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const ask = async (question) => {
    if (!question || busy) return;
    const history = msgs.filter((m) => !m.error).slice(-4);
    setQ("");
    setMsgs((m) => [...m, { role: "me", text: question }]);
    setBusy(true);
    try {
      const text = await askForMentor({ question, history, students, locale: /[\u0600-\u06ff]/.test(question) ? "ar" : "en" });
      setMsgs((m) => [...m, text ? { role: "bot", text } : { role: "bot", text: t("mentor.ai.off"), error: true }]);
    } catch (err) {
      setMsgs((m) => [...m, { role: "bot", text: err.reason ? t("mentor.ai.off") : errorMessage(err, t), error: true }]);
    } finally {
      setBusy(false);
    }
  };
  const start = () => {
    setOpen(true);
    setTip(false);
  };
  const show = (s) => {
    setOpen(false);
    onOpen(s);
  };

  if (!open) {
    return (
      <>
        {tip && summary && (
          <div className="ai-tip" role="status">
            <button type="button" className="link grow" onClick={start}>{summary}</button>
            <button type="button" className="icon-btn" aria-label={t("mentor.ai.hide")} onClick={() => setTip(false)}><X aria-hidden="true" /></button>
          </div>
        )}
        <Button className="ai-fab" onClick={start} aria-haspopup="dialog">
          <Zaki head className="fab-zaki" />{assistantName}{count > 0 && <span className="num"> ({count})</span>}
        </Button>
      </>
    );
  }

  const rows = (list, action) => (
    <ul className="ai-todo">
      {list.slice(0, SHOWN).map(({ student, task }) => (
        <li key={`${student.uid}-${task.id}`}><span><strong dir="auto">{student.name}</strong><br /><span dir="auto">{task.title}</span></span>{action(student)}</li>
      ))}
      {list.length > SHOWN && <li className="muted">{t("mentor.ai.more", { n: list.length - SHOWN })}</li>}
    </ul>
  );
  return (
    <section className="ai-panel" role="dialog" aria-modal="false" aria-label={t("mentor.ai.open")}>
      <header className="ai-head">
        <Zaki head mood={busy ? "thinking" : "idle"} className="ai-zaki" />
        <div><strong>{assistantName}</strong><div className="tiny" style={{ color: "var(--on-navy-2)" }}>{summary || t("mentor.title")}</div></div>
        <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label={t("ai.close")}><X aria-hidden="true" /></button>
      </header>
      <div className="ai-msgs" ref={listRef} aria-live="polite">
        <div className="msg bot">{t("mentor.ai.hello")}</div>
        {count === 0 && <div className="msg bot">{t("mentor.ai.clear")}</div>}
        {todo.toGrade.length > 0 && <><strong className="small">{t("mentor.ai.toGrade", { n: todo.toGrade.length })}</strong>{rows(todo.toGrade, (s) => <Button size="sm" onClick={() => show(s)}>{t("mentor.correct")}</Button>)}</>}
        {todo.late.length > 0 && <><strong className="small">{t("mentor.ai.late", { n: todo.late.length })}</strong>{rows(todo.late, (s) => (s.whatsapp
          ? <RemindButton student={s} courseId={s.courseId} courseTitle={s.courseTitle} tasks={s.tasks} submittedIds={s.submittedIds} now={now} />
          : <Button size="sm" variant="secondary" onClick={() => show(s)}>{t("files.open")}</Button>))}</>}
        <div className="ai-chips">
          {["toGrade", "late", "absent", "students"].map((k) => <Button key={k} size="sm" variant="secondary" disabled={busy} onClick={() => ask(t(`mentor.ai.q.${k}`))}>{t(`mentor.ai.q.${k}`)}</Button>)}
        </div>
        {msgs.map((m, i) => <div key={i} className={`msg ${m.role}`}>{m.text}</div>)}
        {busy && <div className="msg bot muted">{t("ai.thinking")}</div>}
      </div>
      <div>
        <form className="ai-form" onSubmit={(e) => { e.preventDefault(); ask(q.trim()); }}>
          <label className="sr-only" htmlFor="mentor-q">{t("mentor.ai.placeholder")}</label>
          <input id="mentor-q" ref={inputRef} className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("mentor.ai.placeholder")} maxLength={config.limits.maxQuestionChars} autoComplete="off" />
          <Button type="submit" aria-label={t("ai.send")} disabled={!q.trim()} loading={busy}>
            {!busy && <Send aria-hidden="true" style={{ transform: locale === "ar" ? "scaleX(-1)" : undefined }} />}
          </Button>
        </form>
        <p className="ai-privacy">{t("mentor.ai.privacy")}</p>
      </div>
    </section>
  );
}
