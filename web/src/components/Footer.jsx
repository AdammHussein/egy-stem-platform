import { useI18n } from "../i18n/I18nProvider";
import { LOGO_URL, WHATSAPP_URL } from "../lib/data";

// The two STEM.org badges: dark lettering for light mode, white for dark mode. app.css shows the right one,
// and the hidden one is never downloaded.
const BADGES = ["dark", "light"];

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
          {BADGES.map((ink) => (
            <img key={ink} className={`footer-badges ${ink}`} src={`${import.meta.env.BASE_URL}stem-badges-${ink}.webp`} alt={t("home.accredited")} width="264" height="60" loading="lazy" />
          ))}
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
