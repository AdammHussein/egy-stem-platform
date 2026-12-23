import { useState } from "react";
import { errorMessage, saveStudentDetails } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { INFO_KEYS, infoProblems, infoValues } from "../../lib/studentInfo";
import InfoFields from "../../components/InfoFields";
import { Button, Field, Notice, useToast } from "../../components/ui";

const AGES = [["8-12", "auth.age8"], ["13-17", "auth.age13"], ["18+", "auth.age18"]];

/** Admin: correct what a student wrote about themselves. Guardian details may stay empty: the admin may not know them. */
export default function EditStudent({ r, onDone, onCancel }) {
  const { t } = useI18n();
  const toast = useToast();
  const [start] = useState(() => ({ name: r.name || "", ageGroup: r.ageGroup || "", ...infoValues(r) }));
  const [f, setF] = useState(start);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    const untouched = !r.complete && INFO_KEYS.every((k) => f[k].trim() === start[k]); // only the account's name or age changes
    const bad = untouched ? {} : infoProblems(f, { parent: false }, t);
    if (!f.name.trim()) bad.name = t("common.required");
    setErrors(bad);
    if (Object.keys(bad).length) return;
    setBusy(true);
    try {
      await saveStudentDetails(r, f, !untouched);
      toast(t("dash.saved"));
      await onDone();
    } catch (err) {
      toast(errorMessage(err, t));
      setBusy(false);
    }
  };
  return (
    <form className="stack staff-form" onSubmit={save} noValidate>
      <h3>{t("staff.editInfo")}</h3>
      {Object.keys(errors).length > 0 && <Notice tone="bad">{t("info.fix")}</Notice>}
      <div className="form-grid">
        {!r.complete && <Field label={t("staff.accountName")} error={errors.name}><input className="input" dir="auto" maxLength={80} autoComplete="off" value={f.name} onChange={set("name")} aria-invalid={Boolean(errors.name)} /></Field>}
        <Field label={t("auth.ageGroup")}>
          <select className="select" value={f.ageGroup} onChange={set("ageGroup")}>
            {!r.ageGroup && <option value="">—</option>}
            {AGES.map(([v, k]) => <option key={v} value={v}>{t(k)}</option>)}
          </select>
        </Field>
      </div>
      <InfoFields f={f} set={set} errors={errors} parent={false} />
      <div className="row">
        <Button type="submit" loading={busy}>{t("common.save")}</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>{t("common.cancel")}</Button>
      </div>
    </form>
  );
}
