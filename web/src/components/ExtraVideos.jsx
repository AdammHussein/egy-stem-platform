import { useState } from "react";
import { PlayCircle, Plus, Trash2 } from "lucide-react";
import { errorMessage } from "../firebase/api";
import { useI18n } from "../i18n/I18nProvider";
import { MAX_EXTRAS, extrasOf, saveExtras } from "../lib/extras";
import { parseLiveUrl } from "../lib/live";
import { postNews } from "../lib/news";
import { useLive } from "../lib/useFirestore";
import { Button, Field, useToast } from "./ui";

/** Course staff: short YouTube videos beside the lecture. Saved at once. */
export default function ExtraVideosEditor({ session }) {
  const { t } = useI18n();
  const toast = useToast();
  const items = useLive(session.extras ? extrasOf(session.id) : null, session.extras ? `extras-${session.id}` : null).data?.items || [];
  const [f, setF] = useState({ title: "", url: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const save = async (next) => {
    setBusy(true);
    try {
      await saveExtras(session, next);
      return true;
    } catch (err) {
      toast(errorMessage(err, t));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = async () => {
    const id = parseLiveUrl(f.url)?.youtubeId;
    const bad = { ...(!f.title.trim() && { title: t("common.required") }), ...(!id && { url: t("extras.badLink") }) };
    setErrors(bad);
    if (Object.keys(bad).length) return;
    const title = f.title.trim().slice(0, 140);
    if (!(await save([...items, { title, youtubeId: id }]))) return;
    postNews({ courseId: session.courseId, kind: "video", refId: `${session.id}-${id}`, sessionId: session.id, title, note: session.title });
    setF({ title: "", url: "" });
  };
  // Not a <form>: Enter adds the video.
  const enter = (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } };
  return (
    <div className="stack" style={{ gap: 10 }}>
      {items.length > 0 && (
        <ul className="file-list">
          {items.map((x, i) => (
            <li key={`${x.youtubeId}-${i}`}><PlayCircle aria-hidden="true" /><span dir="auto">{x.title}</span><button type="button" className="icon-btn" disabled={busy} aria-label={`${t("teach.delete")}: ${x.title}`} onClick={() => window.confirm(`${t("teach.delete")}: ${x.title}?`) && save(items.filter((_, k) => k !== i))}><Trash2 aria-hidden="true" /></button></li>
          ))}
        </ul>
      )}
      {items.length < MAX_EXTRAS && (
        <div className="form-grid" onKeyDown={enter}>
          <Field label={t("teach.title_")} error={errors.title}><input className="input" maxLength={140} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} aria-invalid={Boolean(errors.title)} /></Field>
          <Field label={t("extras.link")} error={errors.url}><input className="input" type="url" dir="ltr" placeholder="https://youtu.be/…" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} aria-invalid={Boolean(errors.url)} /></Field>
          <div><Button type="button" size="sm" variant="secondary" loading={busy} onClick={add}><Plus aria-hidden="true" />{t("extras.add")}</Button></div>
        </div>
      )}
      <small className="hint">{t("extras.hint")}</small>
    </div>
  );
}
