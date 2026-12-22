import { useI18n } from "../i18n/I18nProvider";
import { WHATSAPP_URL } from "../lib/data";

export default function Footer() {
  const { t } = useI18n();
  return (
    <footer className="footer">
      <div className="container">
        <div>
          <strong>EGY STEM</strong>
          <p>{t("app.tagline")}</p>
        </div>
        <div className="row small">
          <a href={WHATSAPP_URL} target="_blank" rel="noreferrer">WhatsApp</a>
          <a href="https://instagram.com/egystem" target="_blank" rel="noreferrer">Instagram</a>
          <a href="https://facebook.com/EGY.STEM.EDU" target="_blank" rel="noreferrer">Facebook</a>
          <a href="https://egystem.com" target="_blank" rel="noreferrer">egystem.com</a>
        </div>
      </div>
    </footer>
  );
}
