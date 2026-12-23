import { useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteAccount, errorMessage } from "../firebase/api";
import { useI18n } from "../i18n/I18nProvider";
import { Button, Field, Notice, useToast } from "./ui";

/** Admin: erase someone for good. They type the name first, because there is no way back. */
export default function DeleteAccount({ r, onDone }) {
  const { t } = useI18n();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const same = (a) => a.trim().replace(/\s+/g, " ").toLowerCase();
  if (!open) return <div><Button size="sm" variant="ghost" onClick={() => setOpen(true)}><Trash2 aria-hidden="true" />{t("del.open")}</Button></div>;
  const erase = async (e) => {
    e.preventDefault();
    if (same(typed) !== same(r.name)) return;
    setBusy(true);
    try {
      await deleteAccount(r.uid);
      toast(t("del.done"));
      await onDone();
    } catch (err) {
      toast(`${errorMessage(err, t)} ${t("del.again")}`);
      setBusy(false);
    }
  };
  return (
    <form className="stack" style={{ gap: 10 }} onSubmit={erase}>
      <Notice tone="bad">{t("del.what")}</Notice>
      <Field label={t("del.type", { name: r.name })}><input className="input" dir="auto" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} /></Field>
      <div className="row">
        <Button type="submit" size="sm" variant="danger" loading={busy} disabled={busy || same(typed) !== same(r.name)}>{t("del.now")}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => { setOpen(false); setTyped(""); }}>{t("common.cancel")}</Button>
      </div>
    </form>
  );
}
