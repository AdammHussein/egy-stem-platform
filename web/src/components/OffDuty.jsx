import { Clock } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { Empty } from "./ui";
import Hours from "./Hours";

/** Shown to a mentor or instructor whose account is locked outside their work hours. */
export default function OffDuty() {
  const { t } = useI18n();
  const { hours } = useAuth();
  return (
    <div className="container page">
      <Empty icon={Clock}>{t("staff.offDuty")}<br /><Hours hours={hours} /></Empty>
    </div>
  );
}
