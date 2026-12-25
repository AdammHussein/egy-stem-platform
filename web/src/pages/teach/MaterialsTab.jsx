import { useState } from "react";
import { addDoc, collection, doc, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { FileText, FileUp, Pencil, Plus, Trash2 } from "lucide-react";
import { db } from "../../firebase/config";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { moveToTrash } from "../../lib/trash";
import { useNoStrayDrops } from "../../lib/useNoStrayDrops";
import { Button, Empty, Field, Notice, useToast } from "../../components/ui";

const MAX = 60000;

/** Course material the assistant is grounded in. */
export default function MaterialsTab({ courseId }) {
  const { t } = useI18n();
  const toast = useToast();
  const mats = useLive(query(collection(db, "courseMaterials"), where("courseId", "==", courseId)), `t-mats-${courseId}`);
  const [editing, setEditing] = useState(null);
  const [f, setF] = useState({ title: "", text: "" });
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [said, setSaid] = useState([]);
  useNoStrayDrops();

  // Each file becomes one material named after it. The same name again replaces it, so a corrected file is just dropped again.
  const take = async (files) => {
    setBusy(true);
    setSaid([]);
    const { readQuizFile } = await import("../../lib/readQuizFile");
    const out = [];
    for (const file of files) {
      const title = file.name.replace(/\.\w+$/, "").slice(0, 140);
      try {
        const text = (await readQuizFile(file)).trim();
        const data = { courseId, title, text: text.slice(0, MAX), updatedAt: serverTimestamp() };
        const old = (mats.data || []).find((m) => m.title === title);
        if (old) await updateDoc(doc(db, "courseMaterials", old.id), data);
        else await addDoc(collection(db, "courseMaterials"), data);
        out.push({ ok: true, text: t(text.length > MAX ? "teach.materialCut" : "teach.materialRead", { name: title }) });
      } catch (err) {
        out.push({ ok: false, text: `${title}: ${["type", "size", "unreadable", "scanned"].includes(err.message) ? t(`quiz.file.${err.message}`) : t("err.generic")}` });
      }
      setSaid([...out]);
    }
    setBusy(false);
  };

  const start = (m) => {
    setEditing(m || "new");
    setF({ title: m?.title || "", text: m?.text || "" });
  };

  const save = async (e) => {
    e.preventDefault();
    if (!f.title.trim() || !f.text.trim()) return;
    setBusy(true);
    const data = { courseId, title: f.title.trim().slice(0, 140), text: f.text.slice(0, MAX), updatedAt: serverTimestamp() };
    try {
      if (editing === "new") await addDoc(collection(db, "courseMaterials"), data);
      else await updateDoc(doc(db, "courseMaterials", editing.id), data);
      setEditing(null);
    } catch {
      toast(t("err.generic"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <Notice>{t("teach.materialsLead")}</Notice>
      {editing ? (
        <form className="panel stack" onSubmit={save}>
          <Field label={t("teach.title_")}>
            <input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={140} required />
          </Field>
          <Field label={t("teach.text")} hint={`${f.text.length.toLocaleString()} / 60,000`}>
            <textarea className="textarea" style={{ minHeight: 260 }} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} maxLength={MAX} required />
          </Field>
          <div className="row">
            <Button type="submit" loading={busy}>{t("teach.save")}</Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>{t("teach.cancel")}</Button>
          </div>
        </form>
      ) : (
        <>
          <label
            className={`dropzone slim ${over ? "over" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) take([...e.dataTransfer.files]); }}
          >
            <input type="file" multiple disabled={busy} className="sr-only" accept=".pdf,.docx,.txt,.md" onChange={(e) => { take([...e.target.files]); e.target.value = ""; }} />
            <span className="dropzone-text"><FileUp aria-hidden="true" />{t(busy ? "teach.materialReading" : "teach.materialDrop")}</span>
          </label>
          {said.map((x) => <Notice key={x.text} tone={x.ok ? "ok" : "warn"}>{x.text}</Notice>)}
          <div><Button variant="secondary" onClick={() => start(null)}><Plus aria-hidden="true" />{t("teach.addMaterial")}</Button></div>
        </>
      )}
      {(mats.data || []).length === 0 ? (
        <Empty icon={FileText}>—</Empty>
      ) : (
        <ul className="panel flush list">
          {mats.data.map((m) => (
            <li key={m.id} className="row-between">
              <div>
                <strong>{m.title}</strong>
                <p className="tiny muted num">{(m.text || "").length.toLocaleString()} chars</p>
              </div>
              <div className="row" style={{ gap: 4 }}>
                <button type="button" className="icon-btn" aria-label={`${t("teach.edit")}: ${m.title}`} onClick={() => start(m)}><Pencil aria-hidden="true" /></button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`${t("teach.delete")}: ${m.title}`}
                  onClick={() => window.confirm(`${t("teach.delete")}: ${m.title}?`) && moveToTrash({ kind: "material", title: m.title, courseId, paths: [`courseMaterials/${m.id}`] }).then(() => toast(t("bin.moved")), () => toast(t("err.generic")))}
                >
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
