import { useState } from "react";
import { X } from "lucide-react";
import { useI18n } from "../i18n/I18nProvider";
import { device } from "../lib/desktop";
import { Notice } from "./ui";

const KEY = "install-hint";
const installed = () => window.navigator.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches;

/** iPhone and iPad only: how to put the site on the Home Screen, where it opens full screen like an app. */
export default function InstallHint() {
  const { t } = useI18n();
  const [show, setShow] = useState(() => device === "ios" && !installed() && localStorage.getItem(KEY) !== "0");
  if (!show) return null;
  const close = () => {
    localStorage.setItem(KEY, "0");
    setShow(false);
  };
  return (
    <div style={{ marginBlockEnd: 24 }}>
      <Notice action={<button type="button" className="btn ghost sm" onClick={close} aria-label={t("common.close")}><X aria-hidden="true" /></button>}>
        <strong>{t("install.title")}</strong>
        <br />
        {t("install.steps")}
      </Notice>
    </div>
  );
}
