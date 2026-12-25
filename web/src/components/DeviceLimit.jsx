import { useState } from "react";
import { ArrowRightLeft, MonitorSmartphone } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { errorMessage } from "../firebase/api";
import { WHATSAPP_URL } from "../lib/data";
import { DEVICE_LIMIT } from "../../../shared/logic/devices.js";
import { Button, Notice } from "./ui";

/** Instead of the site, on a device over the limit. It opens by itself as soon as a place is free. */
export default function DeviceLimit() {
  const { t, fmtDate } = useI18n();
  const { device, logout, moveHere } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const move = async () => {
    setBusy(true);
    setError("");
    await moveHere().catch((err) => setError(errorMessage(err, t)));
    setBusy(false);
  };
  return (
    <main className="auth-page">
      <div className="auth-card" role="alert">
        <h1>{t("device.fullTitle", { n: DEVICE_LIMIT })}</h1>
        <ul className="list panel flush">
          {device.list.map((d) => (
            <li key={d.sid} className="row" style={{ gap: 10 }}>
              <MonitorSmartphone aria-hidden="true" size={18} />
              <span><bdi>{d.name}</bdi><br /><small className="muted">{t("device.seen")}: {fmtDate(d.seen)}</small></span>
            </li>
          ))}
        </ul>
        {device.nextMove ? <p>{t("device.noMoves", { date: fmtDate(new Date(device.nextMove)) })}</p> : (
          <>
            <p>{t("device.moveHow")}</p>
            <Button loading={busy} onClick={move}><ArrowRightLeft aria-hidden="true" />{t("device.move")}</Button>
          </>
        )}
        {error && <Notice tone="bad">{error}</Notice>}
        <a className="btn secondary" href={WHATSAPP_URL} target="_blank" rel="noreferrer">{t("device.contact")}</a>
        <Button variant="ghost" onClick={logout}>{t("nav.logout")}</Button>
      </div>
    </main>
  );
}
