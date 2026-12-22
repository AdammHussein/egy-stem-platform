import { useEffect, useId, useState } from "react";
import { ImageUp, Trash2 } from "lucide-react";
import { useI18n } from "../i18n/I18nProvider";
import { imageProblem, shrinkImage } from "../lib/image";
import { Button } from "./ui";

/** Picture field: drop a file on it or click to choose one. value: image URL or "". */
export default function ImageUpload({ label, value, onChange }) {
  const { t } = useI18n();
  const id = useId();
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // A file dropped just outside the box would otherwise replace the page and lose the form.
  useEffect(() => {
    const stop = (e) => e.preventDefault();
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  const take = async (file) => {
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) return setError(t(`image.${problem}`));
    setError("");
    setBusy(true);
    try {
      onChange(await shrinkImage(file));
    } catch {
      setError(t("image.unreadable"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="field full">
      <span>{label}</span>
      <label
        className={`dropzone ${over ? "over" : ""}`}
        htmlFor={id}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}
      >
        <input id={id} type="file" className="sr-only" accept="image/*" disabled={busy} onChange={(e) => { take(e.target.files[0]); e.target.value = ""; }} />
        {value && <img src={value} alt="" />}
        <span className="dropzone-text">
          <ImageUp aria-hidden="true" />
          {busy ? t("common.loading") : value ? t("image.replace") : t("image.drop")}
        </span>
      </label>
      {error && <small className="err" role="alert">{error}</small>}
      {value && (
        <div><Button type="button" size="sm" variant="ghost" onClick={() => onChange("")}><Trash2 aria-hidden="true" />{t("image.remove")}</Button></div>
      )}
    </div>
  );
}
