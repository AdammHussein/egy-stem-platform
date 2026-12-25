import { useEffect, useRef, useState } from "react";
import { collection, orderBy, query } from "firebase/firestore";
import { ArchiveRestore, DatabaseBackup, Trash2 } from "lucide-react";
import { db } from "../../firebase/config";
import { errorMessage } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { useNames } from "../../lib/useNames";
import { saveFile } from "../../lib/saveFile";
import { KEEP_DAYS, daysLeft, expired, makeBackup, purge, restore } from "../../lib/trash";
import { Button, Empty, Notice, Pill, Skeleton, useToast } from "../../components/ui";

function Backup() {
  const { t } = useI18n();
  const [step, setStep] = useState(null);
  const [done, setDone] = useState(null);
  const run = async () => {
    setDone(null);
    setStep([0, 1]);
    try {
      const { text, records, missing } = await makeBackup((a, b) => setStep([a, b]));
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      await saveFile(url, `egy-stem-backup-${new Date().toISOString().slice(0, 10)}.json`);
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setDone(missing.length ? { tone: "warn", text: t("backup.partly", { n: records, what: missing.join(", ") }) } : { tone: "ok", text: t("backup.done", { n: records.toLocaleString("en") }) });
    } catch {
      setDone({ tone: "bad", text: t("err.generic") });
    } finally {
      setStep(null);
    }
  };
  return (
    <section className="panel stack">
      <h2>{t("backup.title")}</h2>
      <p>{t("backup.what")}</p>
      <div className="row"><Button loading={Boolean(step)} onClick={run}><DatabaseBackup aria-hidden="true" />{t("backup.get")}</Button>{step && <span className="small muted num" role="status">{Math.round((step[0] / step[1]) * 100)}%</span>}</div>
      {done && <Notice tone={done.tone}>{done.text}</Notice>}
    </section>
  );
}

/** Admin: put back what was deleted in the last 30 days, and keep a copy of the whole database. */
export default function BinTab({ courses }) {
  const { t, L, fmtDate } = useI18n();
  const toast = useToast();
  const all = useLive(query(collection(db, "trash"), orderBy("deletedAt", "desc")), "a-trash");
  const [busy, setBusy] = useState("");
  const cleared = useRef(new Set());
  const list = (all.data || []).filter((x) => x.deletedAt);
  const old = list.filter((x) => expired(x));
  const oldIds = old.map((x) => x.id).join(",");
  useEffect(() => {
    for (const x of old) {
      if (cleared.current.has(x.id)) continue;
      cleared.current.add(x.id);
      purge(x).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oldIds]);
  const names = useNames(list.map((x) => x.by));
  const run = async (x, fn, said) => {
    setBusy(x.id);
    try {
      await fn(x);
      toast(t(said));
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy("");
    }
  };
  const shown = list.filter((x) => !expired(x));
  return (
    <div className="stack" style={{ gap: 24 }}>
      <section className="stack" aria-labelledby="bin-h">
        <h2 id="bin-h">{t("bin.title")}</h2>
        <p className="muted">{t("bin.what", { n: KEEP_DAYS })}</p>
        {all.loading ? <Skeleton h={120} /> : shown.length === 0 ? <Empty icon={Trash2}>{t("bin.empty")}</Empty> : (
          <ul className="panel flush list">
            {shown.map((x) => (
              <li key={x.id} className="row-between">
                <div className="stack" style={{ gap: 2 }}>
                  <span><Pill icon={false}>{t(`bin.${x.kind}`)}</Pill> <strong dir="auto">{x.title}</strong></span>
                  <span className="small muted">{L(courses.find((c) => c.id === x.courseId)?.title) || x.courseId} · {t("bin.by", { name: names[x.by]?.name || "…", date: fmtDate(x.deletedAt) })} · {t("bin.left", { n: daysLeft(x) })}</span>
                </div>
                <div className="row">
                  <Button size="sm" loading={busy === x.id} onClick={() => run(x, restore, "bin.restored")}><ArchiveRestore aria-hidden="true" />{t("bin.restore")}</Button>
                  <Button size="sm" variant="ghost" disabled={busy === x.id} onClick={() => window.confirm(t("bin.sure", { title: x.title })) && run(x, purge, "admin.done")}>{t("bin.now")}</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Backup />
    </div>
  );
}
