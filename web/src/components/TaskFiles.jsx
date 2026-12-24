import { useEffect, useState } from "react";
import { Download, FileText, FileUp, Image as ImageIcon, X } from "lucide-react";
import { errorMessage } from "../firebase/api";
import { useI18n } from "../i18n/I18nProvider";
import { MAX_FILES, fileProblem, openSubmissionFile } from "../lib/submissionFiles";
import { useNoStrayDrops } from "../lib/useNoStrayDrops";
import { device } from "../lib/desktop";
import { canSave, saveFile } from "../lib/saveFile";
import PdfPages from "./PdfPages";
import { Button, useToast } from "./ui";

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

// Phones can't show a PDF inside a page, so there it is drawn page by page.
const showsPdf = typeof navigator === "undefined" || (navigator.pdfViewerEnabled !== false && device === "computer");

/** One stored file: load() gives a link to it in this browser. children: more buttons. */
export function OneFile({ f, load, children }) {
  const { t } = useI18n();
  const toast = useToast();
  const [url, setUrl] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const picture = f.type === "image";
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  useEffect(() => {
    if (!picture) return undefined;
    let gone = false;
    load().then((u) => (gone ? URL.revokeObjectURL(u) : setUrl(u)), () => {});
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, picture]);

  const withUrl = async (then) => {
    setBusy(true);
    try {
      const u = url || (await load());
      setUrl(u);
      then(u);
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  const save = () => withUrl((u) => saveFile(u, picture ? f.name.replace(/\.\w+$/, "") + ".jpg" : f.name).catch((err) => toast(errorMessage(err, t))));
  return (
    <li>
      {picture && url && <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={f.name} /></a>}
      <Kind f={f} /><span dir="auto">{f.name}</span><span className="tiny muted num" dir="ltr">{size(f.size)}</span>
      {!picture && (
        <Button type="button" size="sm" variant="secondary" loading={busy && !open} aria-expanded={open} aria-label={`${t(open ? "files.close" : "files.open")}: ${f.name}`} onClick={() => (open ? setOpen(false) : withUrl(() => setOpen(true)))}>
          {t(open ? "files.close" : "files.open")}
        </Button>
      )}
      {canSave() && <Button type="button" size="sm" variant="secondary" disabled={busy} aria-label={`${t("files.download")}: ${f.name}`} onClick={save}><Download aria-hidden="true" />{t("files.download")}</Button>}
      {children}
      {open && url && (
        <div className="file-view">
          {showsPdf ? <iframe src={url} title={f.name} /> : <PdfPages url={url} title={f.name} />}
          {showsPdf && <a className="link small" href={url} target="_blank" rel="noreferrer">{t("files.newTab")}</a>}
        </div>
      )}
    </li>
  );
}

/** Files someone handed in: pictures show at once, PDFs open under their name. */
export function SubmittedFiles({ submission }) {
  if (!submission?.files?.length) return null;
  const version = submission.submittedAt?.toMillis?.() || 0;
  return (
    <ul className="file-list">
      {submission.files.map((f) => <OneFile key={`${f.slot}-${version}`} f={f} load={() => openSubmissionFile(`${submission.taskId}_${submission.uid}`, f)} />)}
    </ul>
  );
}
