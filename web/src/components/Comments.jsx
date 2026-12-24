import { useState } from "react";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { BellRing, MessageSquareOff, Reply, Send, Trash2 } from "lucide-react";
import { db } from "../firebase/config";
import { addComment, deleteComment, errorMessage, setCommentsOff } from "../firebase/api";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { toMillis } from "../lib/data";
import { ago } from "../lib/comments";
import { liveState } from "../lib/live";
import { useLive } from "../lib/useFirestore";
import { useNames } from "../lib/useNames";
import { useNow } from "../lib/useNow";
import { cleanComment } from "../../../shared/logic/safety.js";
import { Button, Pill, Skeleton, useToast } from "./ui";

const MAX = 60;

/** Students send a comment about one lecture; only the course's staff see them, under that lecture, newest first. */
export default function Comments({ session: s }) {
  const { t, locale } = useI18n();
  const { user, profile, isStaff } = useAuth();
  const toast = useToast();
  const now = useNow(30_000);
  const [text, setText] = useState("");
  const [to, setTo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [allow, setAllow] = useState(() => ("Notification" in window ? Notification.permission : "denied"));
  const list = useLive(
    isStaff && query(collection(db, "comments"), where("courseId", "==", s.courseId), where("sessionId", "==", s.id), orderBy("createdAt", "desc"), limit(MAX)),
    isStaff ? `comments-${s.id}` : null
  );
  const comments = list.data || [];
  const names = useNames(isStaff ? comments.filter((c) => !c.staff).map((c) => c.uid) : []); // classmates see first names only
  const by = Object.fromEntries(comments.map((c) => [c.id, c]));
  const closed = s.commentsOff === true && !isStaff;

  const run = async (fn) => {
    try {
      await fn();
    } catch (err) {
      toast(errorMessage(err, t));
    }
  };
  const send = async (e) => {
    e.preventDefault();
    const { text: clean, problem, hid } = cleanComment(text, isStaff);
    if (!clean) return;
    if (problem) return setError(t(`comments.${problem}`));
    setBusy(true);
    setError("");
    setSent(false);
    await run(async () => {
      await addComment({ session: s, name: profile?.name, text: clean, staff: isStaff, live: liveState(s) === "open", replyTo: to });
      setText("");
      setTo(null);
      setSent(true);
      if (hid) setError(t("comments.hid"));
    });
    setBusy(false);
  };

  return (
    <section className="comments" aria-label={t("comments.title")}>
      <div className="row-between">
        <h2>{t("comments.title")}</h2>
        {isStaff && (
          <button type="button" className="btn ghost sm" aria-pressed={s.commentsOff === true} onClick={() => run(() => setCommentsOff(s.id, !s.commentsOff))}>
            <MessageSquareOff aria-hidden="true" />{t(s.commentsOff ? "comments.open" : "comments.close")}
          </button>
        )}
      </div>
      {!isStaff && !closed && <p className="small muted">{t("comments.private")}</p>}
      {isStaff && allow === "default" && <div><Button size="sm" variant="secondary" onClick={() => Notification.requestPermission().then(setAllow)}><BellRing aria-hidden="true" />{t("comments.notify")}</Button></div>}
      {closed ? <p className="small muted">{t("comments.closed")}</p> : (!isStaff || to) && (
        <form className="comment-form" onSubmit={send}>
          {to && <p className="tiny muted row" style={{ gap: 6 }}>{t("comments.replyTo", { name: names[to.uid]?.name || to.name })}<button type="button" className="link" onClick={() => setTo(null)}>{t("common.cancel")}</button></p>}
          <textarea
            className="textarea" rows="2" dir="auto" maxLength={500} value={text} placeholder={t(isStaff ? "comments.staffHint" : "comments.hint")} aria-label={t("comments.write")}
            onChange={(e) => { setText(e.target.value); setError(""); setSent(false); }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }}
          />
          <Button type="submit" size="sm" loading={busy} disabled={!text.trim()} aria-label={t("comments.send")}>{!busy && <Send aria-hidden="true" />}</Button>
          {error && <small className="err" role="alert">{error}</small>}
        </form>
      )}
      {sent && !error && <p className="small" role="status">{t(isStaff ? "comments.replySent" : "comments.sent")}</p>}
      {!isStaff ? null : list.loading ? <Skeleton h={80} /> : comments.length === 0 ? <p className="small muted">{t("comments.empty")}</p> : (
        <ul>
          {comments.map((c) => (
            <li key={c.id} data-staff={c.staff}>
              <span className="comment-who">
                <strong dir="auto">{names[c.uid]?.name || c.name}</strong>
                {c.staff && <Pill tone="info" icon={false}>{t("comments.team")}</Pill>}
                {c.live && <Pill tone="bad" icon={false}>{t("comments.live")}</Pill>}
                <time className="tiny muted">{ago(toMillis(c.createdAt), now, locale)}</time>
              </span>
              {c.replyTo && by[c.replyTo] && <p className="comment-quote" dir="auto">{by[c.replyTo].text}</p>}
              <p dir="auto">{c.text}</p>
              <span className="comment-tools">
                {isStaff && !c.staff && <button type="button" onClick={() => setTo(c)}><Reply aria-hidden="true" />{t("comments.reply")}</button>}
                {(isStaff || c.uid === user.uid) && <button type="button" onClick={() => window.confirm(t("comments.deleteAsk")) && run(() => deleteComment(c.id))}><Trash2 aria-hidden="true" />{t("teach.delete")}</button>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
