import { Fragment, useCallback, useEffect, useState } from "react";
import { addDoc, collection, doc, getDoc, query, serverTimestamp, where } from "firebase/firestore";
import { AlertTriangle, MessageSquare, RefreshCw, Users } from "lucide-react";
import { auth, db } from "../../firebase/config";
import { errorMessage, setMentor } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { loadFollowUp } from "../../lib/followup";
import { useLive } from "../../lib/useFirestore";
import { Button, Empty, Notice, Pill, Progress, Skeleton, useToast } from "../../components/ui";

function MessageRow({ uid, courseId, onDone }) {
  const { t } = useI18n();
  const toast = useToast();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async (e) => {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      await addDoc(collection(db, "messages"), {
        toUid: uid, fromUid: auth.currentUser.uid, courseId, body: body.trim().slice(0, 3000), createdAt: serverTimestamp(), readAt: null,
      });
      toast(t("teach.sent"));
      onDone();
    } catch {
      toast(t("err.generic"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="row" onSubmit={send} style={{ alignItems: "stretch" }}>
      <label className="sr-only" htmlFor={`m-${uid}`}>{t("teach.body")}</label>
      <textarea id={`m-${uid}`} className="textarea grow" style={{ minHeight: 64 }} value={body} onChange={(e) => setBody(e.target.value)} maxLength={3000} autoFocus />
      <Button type="submit" size="sm" loading={busy}>{t("teach.sendMessage")}</Button>
    </form>
  );
}

/** Everyone with the mentor role, for the list in each row. */
function useMentors() {
  const roles = useLive(query(collection(db, "roles"), where("role", "==", "mentor")), "t-mentors");
  const [names, setNames] = useState({});
  const ids = (roles.data || []).filter((r) => !r.disabled).map((r) => r.id).sort().join(",");
  useEffect(() => {
    if (!ids) return;
    Promise.all(ids.split(",").map((u) => getDoc(doc(db, "users", u)).catch(() => null)))
      .then((snaps) => setNames(Object.fromEntries(ids.split(",").map((u, i) => [u, snaps[i]?.data()?.name || u.slice(0, 6)]))));
  }, [ids]);
  return ids ? ids.split(",").map((uid) => ({ uid, name: names[uid] || "…" })) : [];
}

function MentorPicker({ uid, name, courseId, mentors }) {
  const { t } = useI18n();
  const toast = useToast();
  const saved = useLive(doc(db, "mentoring", uid), `mentoring-${uid}`);
  const current = saved.data?.mentors?.[courseId] || "";
  const choose = async (e) => {
    try {
      await setMentor({ uid, courseId, mentorUid: e.target.value });
      toast(t("dash.saved"));
    } catch (err) {
      toast(errorMessage(err, t));
    }
  };
  return (
    <select className="select" style={{ minWidth: 130 }} aria-label={`${t("admin.mentor")}: ${name}`} value={mentors.some((m) => m.uid === current) ? current : ""} onChange={choose} disabled={saved.loading}>
      <option value="">—</option>
      {mentors.map((m) => <option key={m.uid} value={m.uid}>{m.name}</option>)}
    </select>
  );
}

export default function StudentsTab({ courseId }) {
  const { t } = useI18n();
  const toast = useToast();
  const [students, setStudents] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [openMsg, setOpenMsg] = useState(null);
  const mentors = useMentors();

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setStudents(await loadFollowUp(courseId));
    } catch (err) {
      setStudents((s) => s || []);
      toast(errorMessage(err, t));
    } finally {
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);
  useEffect(() => void refresh(), [refresh]);

  if (!students) return <Skeleton h={240} />;
  const rows = students
    .map((st) => ({ uid: st.uid, name: st.name, st }))
    .sort((a, b) => (b.st.atRisk ? 1 : 0) - (a.st.atRisk ? 1 : 0) || a.name.localeCompare(b.name));

  const lastActive = (st) => {
    const ms = st.lastActiveAt;
    if (!ms) return t("teach.never");
    const d = Math.floor((Date.now() - ms) / 86400000);
    return d < 1 ? t("teach.today") : t("teach.daysAgo", { n: d });
  };

  return (
    <div className="stack">
      <div className="row-between">
        <p className="small muted">{t("teach.statsHint")}</p>
        <Button variant="secondary" size="sm" onClick={refresh} loading={refreshing}>
          {!refreshing && <RefreshCw aria-hidden="true" />}
          {t("teach.refresh")}
        </Button>
      </div>
      {rows.filter((r) => r.st.atRisk).length > 0 && (
        <Notice tone="warn">
          <strong className="num">{rows.filter((r) => r.st.atRisk).length}</strong> {t("teach.atRisk")}
        </Notice>
      )}
      {rows.length === 0 ? (
        <Empty icon={Users}>{t("teach.noStudents")}</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">{t("auth.name")}</th>
                <th scope="col">{t("admin.mentor")}</th>
                <th scope="col">{t("teach.lastActive")}</th>
                <th scope="col">{t("teach.videos")}</th>
                <th scope="col" className="num">{t("teach.pending")}</th>
                <th scope="col" className="num">{t("teach.late")}</th>
                <th scope="col" className="num">{t("teach.score")}</th>
                <th scope="col" className="num">{t("dash.points")}</th>
                <th scope="col"><span className="sr-only">{t("teach.message")}</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ uid, name, st }) => (
                <Fragment key={uid}>
                  <tr>
                    <td>
                      <div className="stack" style={{ gap: 4 }}>
                        <strong>{name}</strong>
                        {st.atRisk && (
                          <div className="row" style={{ gap: 4 }}>
                            <Pill tone="warn" icon={false}><AlertTriangle aria-hidden="true" />{t("teach.atRisk")}</Pill>
                            {(st.riskReasons || []).map((r) => <span key={r} className="tiny muted">{t(`teach.reason.${r}`)}</span>)}
                          </div>
                        )}
                      </div>
                    </td>
                    <td>{mentors.length ? <MentorPicker uid={uid} name={name} courseId={courseId} mentors={mentors} /> : <span className="tiny muted">{t("mentor.noneYet")}</span>}</td>
                    <td className="small">{lastActive(st)}</td>
                    <td style={{ minWidth: 140 }}>
                      {st.videosTotal ? (
                        <div className="stack" style={{ gap: 4 }}>
                          <span className="tiny num">{st.videosCompleted}/{st.videosTotal}</span>
                          <Progress value={st.videoProgressPct} label={t("teach.videos")} />
                        </div>
                      ) : "–"}
                    </td>
                    <td className="num">{st.pendingTaskIds?.length ?? "–"}</td>
                    <td className="num">{st.lateTaskIds?.length ? <Pill tone="warn" icon={false}>{st.lateTaskIds.length}</Pill> : st.lateTaskIds ? 0 : "–"}</td>
                    <td className="num">{st.scorePct != null ? `${st.scorePct}%` : "–"}</td>
                    <td className="num">{st.points}</td>
                    <td>
                      <button type="button" className="icon-btn" aria-label={`${t("teach.message")}: ${name}`} aria-expanded={openMsg === uid} onClick={() => setOpenMsg(openMsg === uid ? null : uid)}>
                        <MessageSquare aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                  {openMsg === uid && (
                    <tr>
                      <td colSpan={9}><MessageRow uid={uid} courseId={courseId} onDone={() => setOpenMsg(null)} /></td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
