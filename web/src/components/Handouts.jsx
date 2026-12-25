import { useState } from "react";
import { FileUp, Trash2 } from "lucide-react";
import { errorMessage } from "../firebase/api";
import { useI18n } from "../i18n/I18nProvider";
import { MAX_HANDOUTS, addHandout, handoutsOf, openHandout, removeHandouts } from "../lib/handouts";
import { postNews } from "../lib/news";
import { useLive } from "../lib/useFirestore";
import { useNoStrayDrops } from "../lib/useNoStrayDrops";
import { OneFile } from "./TaskFiles";
import { useToast } from "./ui";

const inOrder = (list) => [...(list || [])].sort((a, b) => a.id.localeCompare(b.id));

/** The lecture's PDFs, on its page. Nothing shows when there are none. */
export function Handouts({ session }) {
  const { t } = useI18n();
  const list = inOrder(useLive(handoutsOf(session), `handouts-${session.id}`).data);
  if (!list.length) return null;
  return (
    <section className="panel stack" aria-labelledby="handouts-h" style={{ gap: 12 }}>
      <h2 id="handouts-h" style={{ fontSize: "1.125rem" }}>{t("handouts.title")}</h2>
      <ul className="file-list">{list.map((h) => <OneFile key={h.id + h.name} f={{ ...h, type: "pdf" }} load={() => openHandout(h)} />)}</ul>
    </section>
  );
}

/** Course staff: drop PDFs on a lecture. They are saved at once. */
export function HandoutsEditor({ session }) {
  const { t } = useI18n();
  const toast = useToast();
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useNoStrayDrops();
  const list = inOrder(useLive(handoutsOf(session), `handouts-${session.id}`).data);
  const take = async (files) => {
    setError("");
    setBusy(true);
    const now = [...list];
    try {
      for (const f of files) {
        now.push(await addHandout(session, f, now));
        postNews({ courseId: session.courseId, kind: "file", refId: now.at(-1).id, sessionId: session.id, title: f.name, note: session.title });
      }
    } catch (err) {
      setError(["many", "type", "size", "unreadable"].includes(err.message) ? t(`handouts.${err.message}`) : errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  const remove = (h) => window.confirm(`${t("teach.delete")}: ${h.name}?`) && removeHandouts(session, [h]).catch((err) => toast(errorMessage(err, t)));
  return (
    <div className="stack" style={{ gap: 10 }}>
      {list.length > 0 && (
        <ul className="file-list">
          {list.map((h) => (
            <OneFile key={h.id + h.name} f={{ ...h, type: "pdf" }} load={() => openHandout(h)}>
              <button type="button" className="icon-btn" aria-label={`${t("teach.delete")}: ${h.name}`} onClick={() => remove(h)}><Trash2 aria-hidden="true" /></button>
            </OneFile>
          ))}
        </ul>
      )}
      {list.length < MAX_HANDOUTS && (
        <label
          className={`dropzone slim ${over ? "over" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) take([...e.dataTransfer.files]); }}
        >
          <input type="file" multiple disabled={busy} className="sr-only" accept="application/pdf,.pdf" onChange={(e) => { take([...e.target.files]); e.target.value = ""; }} />
          <span className="dropzone-text"><FileUp aria-hidden="true" />{t(busy ? "handouts.saving" : "handouts.drop")}</span>
        </label>
      )}
      {error ? <small className="err" role="alert">{error}</small> : <small className="hint">{t("handouts.hint")}</small>}
    </div>
  );
}
