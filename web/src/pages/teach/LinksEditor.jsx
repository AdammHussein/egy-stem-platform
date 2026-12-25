import { useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { Plus, Trash2 } from "lucide-react";
import { db } from "../../firebase/config";
import { errorMessage } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { MAX_LINKS, httpsLink } from "../../lib/links";
import { Button, useToast } from "../../components/ui";

const blank = { title: "", url: "", note: "" };

/** The websites and programs the course uses, shown on its page and beside every lecture. */
export default function LinksEditor({ courseId, course }) {
  const { t } = useI18n();
  const toast = useToast();
  const [rows, setRows] = useState(() => (course.links?.length ? course.links : [blank]));
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const change = (i, k) => (e) => setRows((l) => l.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)));
  const used = rows.filter((r) => r.title.trim() || r.url.trim() || r.note?.trim());
  const save = async (e) => {
    e.preventDefault();
    setChecked(true);
    if (used.some((r) => !r.title.trim() || !httpsLink(r.url))) return;
    setBusy(true);
    try {
      const links = used.map((r) => ({ title: r.title.trim().slice(0, 80), url: httpsLink(r.url), note: (r.note || "").trim().slice(0, 140) }));
      await updateDoc(doc(db, "courses", courseId), { links });
      setRows(links.length ? links : [blank]);
      setChecked(false);
      toast(t("dash.saved"));
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  const box = (r, i, k, props) => {
    const bad = checked && used.includes(r) && (k === "title" ? !r.title.trim() : k === "url" && !httpsLink(r.url));
    return (
      <span className="field">
        <input className="input" aria-label={t(`links.${k}`)} placeholder={t(`links.${k}`)} value={r[k] || ""} onChange={change(i, k)} aria-invalid={bad} {...props} />
        {bad && <small className="err" role="alert">{t(k === "url" ? "links.badUrl" : "common.required")}</small>}
      </span>
    );
  };
  return (
    <details className="panel">
      <summary><strong>{t("links.title")}</strong> <span className="muted num">{course.links?.length || 0}</span></summary>
      <form className="stack" style={{ paddingBlockStart: 16 }} onSubmit={save} noValidate>
        <p className="small muted">{t("links.hint")}</p>
        {rows.map((r, i) => (
          <div key={i} className="link-row">
            {box(r, i, "title", { maxLength: 80 })}
            {box(r, i, "url", { dir: "ltr", inputMode: "url", maxLength: 500 })}
            {box(r, i, "note", { maxLength: 140 })}
            <button type="button" className="icon-btn" aria-label={`${t("teach.delete")}: ${r.title || i + 1}`} onClick={() => setRows((l) => (l.length > 1 ? l.filter((_, j) => j !== i) : [blank]))}><Trash2 aria-hidden="true" /></button>
          </div>
        ))}
        <div className="row">
          <Button type="submit" loading={busy}>{t("common.save")}</Button>
          <Button type="button" variant="secondary" disabled={rows.length >= MAX_LINKS} onClick={() => setRows((l) => [...l, blank])}><Plus aria-hidden="true" />{t("links.add")}</Button>
        </div>
      </form>
    </details>
  );
}
