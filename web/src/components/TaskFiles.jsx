import { useEffect, useState } from "react";
import { Download, FileText, FileUp, Image as ImageIcon, X } from "lucide-react";
import { errorMessage } from "../firebase/api";
import { useI18n } from "../i18n/I18nProvider";
import { MAX_FILES, fileProblem, openSubmissionFile } from "../lib/submissionFiles";
import { useNoStrayDrops } from "../lib/useNoStrayDrops";
import { useToast } from "./ui";

const size = (n) => (n > 1_000_000 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const Kind = ({ f }) => (f.type === "pdf" || f.file?.type === "application/pdf" ? <FileText aria-hidden="true" /> : <ImageIcon aria-hidden="true" />);

/** The student chooses pictures or PDFs. value: files already handed in, and new ones as { file }. */
export function FilePicker({ value, onChange }) {
  const { t } = useI18n();
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  useNoStrayDrops();
  const take = (list) => {
    setError("");
    const next = [...value];
    for (const file of list) {
      const problem = next.length >= MAX_FILES ? "many" : fileProblem(file);
      if (problem) setError(t(`files.${problem}`));
      else next.push({ file, name: file.name, size: file.size });
    }
    onChange(next);
  };
  return (
    <div className="field">
      <span>{t("files.label")}</span>
      {value.length > 0 && (
        <ul className="file-list">
          {value.map((f, i) => (
            <li key={`${f.slot ?? "new"}-${f.name}-${i}`}>
              <Kind f={f} /><span dir="auto">{f.name}</span><span className="tiny muted num" dir="ltr">{size(f.size)}</span>
              <button type="button" className="icon-btn" aria-label={`${t("teach.delete")}: ${f.name}`} onClick={() => onChange(value.filter((_, k) => k !== i))}><X aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
      {value.length < MAX_FILES && (
        <label
          className={`dropzone slim ${over ? "over" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); take([...e.dataTransfer.files]); }}
        >
          <input type="file" multiple className="sr-only" accept="image/*,application/pdf,.pdf" onChange={(e) => { take([...e.target.files]); e.target.value = ""; }} />
          <span className="dropzone-text"><FileUp aria-hidden="true" />{t("files.drop")}</span>
        </label>
      )}
      {error ? <small className="err" role="alert">{error}</small> : <small className="hint">{t("files.hint")}</small>}
    </div>
  );
}

function OneFile({ submissionId, f, version }) {
  const { t } = useI18n();
  const toast = useToast();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const picture = f.type === "image";
  useEffect(() => {
    if (!picture) return undefined;
    let made = "";
    let gone = false;
    openSubmissionFile(submissionId, f).then((u) => (gone ? URL.revokeObjectURL(u) : setUrl((made = u))), () => {});
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submissionId, f.slot, version, picture]);

  const save = async () => {
    setBusy(true);
    try {
      const u = url || (await openSubmissionFile(submissionId, f));
      Object.assign(document.createElement("a"), { href: u, download: picture ? f.name.replace(/\.\w+$/, "") + ".jpg" : f.name }).click();
      if (u !== url) setTimeout(() => URL.revokeObjectURL(u), 10_000);
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <li>
      {picture && url && <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={f.name} /></a>}
      <Kind f={f} /><span dir="auto">{f.name}</span><span className="tiny muted num" dir="ltr">{size(f.size)}</span>
      <button type="button" className="icon-btn" disabled={busy} aria-label={`${t("files.download")}: ${f.name}`} onClick={save}><Download aria-hidden="true" /></button>
    </li>
  );
}

/** Files someone handed in: pictures show, PDFs download. */
export function SubmittedFiles({ submission }) {
  if (!submission?.files?.length) return null;
  const version = submission.submittedAt?.toMillis?.() || 0;
  return (
    <ul className="file-list">
      {submission.files.map((f) => <OneFile key={f.slot} submissionId={`${submission.taskId}_${submission.uid}`} f={f} version={version} />)}
    </ul>
  );
}
