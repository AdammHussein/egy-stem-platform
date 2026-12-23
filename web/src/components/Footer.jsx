import { useI18n } from "../i18n/I18nProvider";
import { LOGO_URL, WHATSAPP_URL } from "../lib/data";

// The two STEM.org badges, on EGY STEM's own image host (the emails use the same picture).
const BADGES_URL = "https://ik.imagekit.io/plze1lhzv/STEM%20Logos1.png?tr=h-168";

export default function Footer() {
  const { t } = useI18n();
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-brand">
          <img src={LOGO_URL} alt="" width="76" height="76" loading="lazy" />
          <div>
            <strong>EGY STEM</strong>
            <p>{t("app.tagline")}</p>
          </div>
          <img className="footer-badges" src={BADGES_URL} alt={t("home.accredited")} width="212" height="56" loading="lazy" />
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
