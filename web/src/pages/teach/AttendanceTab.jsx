import { RefreshCw, Users } from "lucide-react";
import { errorMessage, saveAttendanceMark } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { bookRows } from "../../lib/gradebook";
import { Button, Empty, Skeleton, useToast } from "../../components/ui";
import { useBook } from "./useBook";

export default function AttendanceTab({ courseId, course }) {
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const { book, busy, refresh, change } = useBook(courseId);
  if (!book) return <Skeleton h={240} />;
  const rows = bookRows(book, course);
  if (rows.length === 0) return <Empty icon={Users}>{t("teach.noStudents")}</Empty>;

  const clock = (at) => fmtDate(at, { hour: "numeric", minute: "2-digit" });
  const mark = async (uid, sessionId, status) => {
    try {
      await saveAttendanceMark({ uid, sessionId, courseId, status });
      change("marks", (list) => [...list.filter((m) => m.uid !== uid || m.sessionId !== sessionId), ...(status ? [{ uid, sessionId, courseId, status }] : [])]);
    } catch (err) {
      toast(errorMessage(err, t));
    }
  };

  return (
    <div className="stack">
      <div className="row-between">
        <p className="small muted" style={{ maxWidth: "70ch" }}>{t("att.how")}</p>
        <Button variant="secondary" size="sm" onClick={refresh} loading={busy}>{!busy && <RefreshCw aria-hidden="true" />}{t("att.refresh")}</Button>
      </div>
      <div className="table-wrap">
        <table className="table book">
          <thead>
            <tr>
              <th scope="col">{t("auth.name")}</th>
              {book.sessions.map((s, i) => (
                <th key={s.id} scope="col" title={s.title}>
                  {t("att.session", { n: i + 1 })}
                  <div className="tiny muted">{s.liveAt ? fmtDate(s.liveAt, { day: "numeric", month: "short" }) : t("att.notLive")}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.uid}>
                <th scope="row" dir="auto">{r.name}</th>
                {r.cells.map((c) => (
                  <td key={c.session.id}>
                    <select className="select att" data-status={c.status} aria-label={`${r.name}: ${c.session.title}`} value={c.mark || ""} onChange={(e) => mark(r.uid, c.session.id, e.target.value)}>
                      <option value="">{t(`att.${c.auto}`)}</option>
                      {["present", "partial", "recording", "absent"].map((x) => <option key={x} value={x}>{t(`att.${x}`)} ({t("att.byHand")})</option>)}
                    </select>
                    {c.minutes !== null && (
                      <div className="tiny muted num" title={c.seen?.asked ? t("att.charged", { n: c.seen.answered, of: c.seen.asked }) : undefined}>
                        {t("att.liveMin", { n: c.minutes, of: c.durationMin })}
                        {c.seen?.firstSeen && <div dir="ltr">{clock(c.seen.firstSeen)} – {clock(c.seen.lastSeen)}</div>}
                      </div>
                    )}
                    {c.watched && <div className="tiny muted num">{t("att.recMin", { n: c.watched.minutes, pct: c.watched.pct })}</div>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
