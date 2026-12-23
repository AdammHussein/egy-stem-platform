import { useEffect, useRef, useState } from "react";
import { Zap } from "lucide-react";
import { useI18n } from "../i18n/I18nProvider";
import Zaki from "./Zaki";

/** The robot's low battery over the live picture. It sits inside the player so it also shows in full screen. */
export default function ChargeCard({ charge: { asking, paused, charge }, minutes }) {
  const { t } = useI18n();
  const [thanks, setThanks] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!asking && !thanks) return null;
  const press = () => {
    charge();
    setThanks(true);
    timer.current = setTimeout(() => setThanks(false), 3500);
  };
  return (
    <div className="charge" role={asking ? "alertdialog" : "status"} aria-label={t("charge.title")} data-paused={paused}>
      <Zaki mood={asking ? (paused ? "sleeping" : "sad") : "celebrate"} outfit="stem" />
      <div className="stack" style={{ gap: 8 }}>
        <span className="charge-cell" data-full={!asking} aria-hidden="true"><i /></span>
        <strong>{asking ? t(paused ? "charge.paused" : "charge.low") : t("charge.thanks", { n: Math.max(0, minutes || 0) })}</strong>
        {asking && <button type="button" className="btn signal" onClick={press}><Zap aria-hidden="true" />{t("charge.press")}</button>}
      </div>
    </div>
  );
}
