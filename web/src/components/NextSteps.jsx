import { Link } from "react-router-dom";
import { doc } from "firebase/firestore";
import { db } from "../firebase/config";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { Pill } from "./ui";

export function TeamPerks() {
  const { t } = useI18n();
  return <ul className="perks">{["certificates", "discounts", "letters", "priority", "endorsements"].map((k) => <li key={k}>{t(`join.perk.${k}`)}</li>)}</ul>;
}

/** Under a student's courses: say what you think of them, and join the team. */
export default function NextSteps({ uid, team }) {
  const { t } = useI18n();
  const mine = useLive(team ? doc(db, "applications", uid) : null, team ? `apply-${uid}` : null);
  return (
    <div className="next-steps">
      <section className="panel stack">
        <h2>{t("feed.title")}</h2>
        <p className="muted">{t("feed.lead")}</p>
        <Link className="btn secondary" to="/feedback">{t("feed.open")}</Link>
      </section>
      {team && (
        <section className="board stack">
          <h2>{t("join.title")}</h2>
          <TeamPerks />
          {mine.data?.committee ? <span className="row"><Pill tone="ok">{t("join.got")}</Pill><Link className="btn on-board sm" to="/join-team">{t("join.review")}</Link></span> : <Link className="btn signal" to="/join-team">{t("join.apply")}</Link>}
        </section>
      )}
    </div>
  );
}
