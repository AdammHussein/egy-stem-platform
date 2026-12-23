import { useState } from "react";
import { doc } from "firebase/firestore";
import { db } from "../../firebase/config";
import { errorMessage, signOutDevices } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { Button, useToast } from "../../components/ui";
import { DEVICE_LIMIT, KINDS, listDevices } from "../../../../shared/logic/devices.js";

/** Admin: where a student is signed in now, and a button to end each one. */
export default function Devices({ uid }) {
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const live = useLive(doc(db, "signIns", uid), `signins-${uid}`);
  const [busy, setBusy] = useState(null);
  const list = listDevices(live.data);
  const end = async (key, sids) => {
    setBusy(key);
    try {
      await signOutDevices(uid, sids);
      toast(t("device.ended"));
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className="stack" style={{ gap: 12 }}>
      <h3>{t("device.title")}</h3>
      {!live.loading && list.length === 0 && <p className="small muted">{t(live.data ? "device.none" : "device.never")}</p>}
      {KINDS.map((kind) => {
        const mine = list.filter((d) => d.kind === kind);
        return mine.length > 0 && (
          <div key={kind} className="stack" style={{ gap: 8 }}>
            <p className="small"><strong>{t(`device.${kind}`)}</strong> <span className="muted">{t("device.count", { n: mine.length, max: DEVICE_LIMIT })}</span></p>
            {mine.map((d) => (
              <div key={d.sid} className="row-between">
                <span><bdi>{d.name}</bdi><br /><small className="muted">{t("device.seen")}: {fmtDate(d.seen)}</small></span>
                <Button size="sm" variant="secondary" loading={busy === d.sid} aria-label={`${t("device.end")}: ${d.name}`} onClick={() => end(d.sid, [d.sid])}>{t("device.end")}</Button>
              </div>
            ))}
          </div>
        );
      })}
      {list.length > 1 && <div><Button size="sm" variant="danger" loading={busy === "all"} onClick={() => end("all", list.map((d) => d.sid))}>{t("device.endAll")}</Button></div>}
    </section>
  );
}
