import { useEffect, useState } from "react";
import { collection } from "firebase/firestore";
import { Award, Download, EyeOff, FileUp, Send, Trash2 } from "lucide-react";
import { db } from "../../firebase/config";
import { errorMessage } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { removeCertificate, saveCertificateFile, saveCertificateLinks, shareCertificates } from "../../lib/certificateStore";
import { certificateSheet, loadStudentRecords } from "../../lib/records";
import { useLive } from "../../lib/useFirestore";
import { downloadXlsx } from "../../lib/xlsx";
import { useNoStrayDrops } from "../../lib/useNoStrayDrops";
import { certificateGap, readLinks, studentIn } from "../../../../shared/logic/certificates.js";
import { Button, Empty, Field, Notice, Pill, Skeleton, useToast } from "../../components/ui";

const TYPES = ".pdf,image/png,image/jpeg,image/webp";
const nameOf = (r) => r.nameEn || r.nameAr || r.name;
const mb = (n) => (n / 1048576).toFixed(n < 1048576 ? 2 : 1);

/** The linked picture, or a warning when the link doesn't open as one. */
function LinkedPicture({ url }) {
  const { t } = useI18n();
  const [bad, setBad] = useState(false);
  return bad ? <Pill tone="bad">{t("cert.badLink")}</Pill> : <a href={url} target="_blank" rel="noreferrer"><img className="cert-thumb" src={url} alt="" loading="lazy" onError={() => setBad(true)} /></a>;
}

function Row({ r, c, busy, picked, onPick, onFile, onLink, onRemove }) {
  const { t } = useI18n();
  const gap = certificateGap(c);
  const link = c?.imageUrl || "";
  return (
    <tr>
      <td><input type="checkbox" checked={picked} disabled={busy || Boolean(gap)} onChange={onPick} aria-label={nameOf(r)} /></td>
      <th scope="row"><bdi>{nameOf(r)}</bdi><div className="tiny muted num" dir="ltr">{r.code}</div></th>
      <td>{gap ? <span className="small muted">{t(c ? `cert.no.${gap}` : "cert.none")}</span> : c.shared ? <Pill tone="ok">{t("cert.shared")}</Pill> : <Pill tone="info">{t("cert.ready")}</Pill>}</td>
      <td>
        <span className="row cert-link">
          {link && <LinkedPicture key={link} url={link} />}
          <input
            key={`in-${link}`} className="input" dir="ltr" type="url" placeholder="https://" defaultValue={link} disabled={busy}
            aria-label={`${nameOf(r)}: ${t("cert.link")}`} onBlur={(e) => e.target.value.trim() !== link && onLink(e.target)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
        </span>
      </td>
      <td className="small">{[c?.pdf, c?.jpeg].filter(Boolean).map((f) => <div key={f.name} className="cert-file"><bdi title={f.name}>{f.name}</bdi><span className="tiny muted num" dir="ltr">{mb(f.size)} MB</span></div>)}</td>
      <td>
        <span className="row" style={{ flexWrap: "nowrap" }}>
          <label className="btn secondary sm"><FileUp aria-hidden="true" />{t("cert.upload")}<input type="file" className="sr-only" accept={TYPES} disabled={busy} onChange={(e) => { onFile(e.target.files[0]); e.target.value = ""; }} /></label>
          {c && <Button size="sm" variant="ghost" disabled={busy} onClick={onRemove} aria-label={`${t("teach.delete")}: ${nameOf(r)}`}><Trash2 aria-hidden="true" /></Button>}
        </span>
      </td>
    </tr>
  );
}

/** The certificates the team designs itself: a picture link for the email, and a file the student downloads. Admins only. */
export default function CertificatesTab({ courses }) {
  const { t, L } = useI18n();
  const toast = useToast();
  const [courseId, setCourseId] = useState(courses[0]?.id || "");
  const [students, setStudents] = useState(null);
  const [busy, setBusy] = useState("");
  const [over, setOver] = useState(false);
  const [paste, setPaste] = useState("");
  const [lost, setLost] = useState([]); // files whose owner isn't clear
  const [problems, setProblems] = useState([]);
  const [picked, setPicked] = useState([]);
  const all = useLive(collection(db, "certificates"), "a-certificates");
  useNoStrayDrops();
  useEffect(() => {
    loadStudentRecords().then((d) => setStudents(d.list), (err) => { setStudents([]); toast(errorMessage(err, t)); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!students || all.loading) return <Skeleton h={280} />;

  const certs = Object.fromEntries((all.data || []).filter((c) => c.courseId === courseId).map((c) => [c.uid, c]));
  const rows = students.filter((r) => r.courseIds.includes(courseId) || certs[r.uid]);
  const ready = rows.filter((r) => !certificateGap(certs[r.uid])).map((r) => r.uid);
  const chosen = ready.filter((uid) => picked.includes(uid));
  const allOn = ready.length > 0 && chosen.length === ready.length;
  const used = (all.data || []).reduce((n, c) => n + (c.pdf?.size || 0) + (c.jpeg?.size || 0), 0);
  const why = (err) => (["type", "size", "unreadable"].includes(err.message) ? t(`cert.err.${err.message}`) : errorMessage(err, t));
  const pick = (id) => { setCourseId(id); setLost([]); setProblems([]); setPicked([]); };

  // One at a time, so a slow connection isn't asked to carry thirty files at once.
  const upload = async (pairs) => {
    const failed = [];
    let done = 0;
    for (const { uid, file } of pairs) {
      setBusy(t("cert.busy", { n: done + failed.length + 1, all: pairs.length }));
      try {
        await saveCertificateFile({ uid, courseId }, file, certs[uid]);
        done++;
      } catch (err) {
        failed.push({ line: file.name, text: why(err) });
      }
    }
    setBusy("");
    setProblems(failed);
    if (done) toast(t("cert.saved", { n: done }));
  };
  const take = (files) => {
    const found = [...files].map((file) => ({ file, uid: studentIn(file.name, rows)?.uid || "" }));
    setLost(found.filter((x) => !x.uid));
    return upload(found.filter((x) => x.uid));
  };
  const run = async (fn) => {
    setBusy(t("common.loading"));
    try {
      await fn();
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy("");
    }
  };
  const share = (shared) => run(async () => {
    const n = await shareCertificates(chosen.map((uid) => certs[uid]), shared, courses.find((c) => c.id === courseId)?.title);
    setPicked([]);
    toast(t(shared ? "cert.sharedCount" : "cert.hiddenCount", { n }));
  });
  const saveLinks = (text) => {
    const { links, problems: bad } = readLinks(text, rows);
    setProblems(bad.map((p) => ({ line: p.line, text: t(`cert.line.${p.why}`) })));
    const n = Object.keys(links).length;
    return n ? run(async () => { await saveCertificateLinks(courseId, links); setPaste(""); toast(t("cert.linksSaved", { n })); }) : undefined;
  };
  const setLink = (r, input) => {
    const url = input.value.trim();
    if (url && !(url.startsWith("https://") && url.length <= 500 && URL.canParse(url))) return toast(t("cert.line.link"));
    return run(() => saveCertificateLinks(courseId, { [r.uid]: url && new URL(url).href }));
  };

  return (
    <div className="stack">
      <Field label={t("admin.courses")} className="cert-course">
        <select className="select" value={courseId} disabled={Boolean(busy)} onChange={(e) => pick(e.target.value)}>
          {courses.map((c) => <option key={c.id} value={c.id}>{L(c.title)}</option>)}
        </select>
      </Field>
      {rows.length === 0 ? <Empty icon={Award}>{t("cert.noStudents")}</Empty> : (
        <>
          <div className="row">
            <Button size="sm" variant="secondary" disabled={!rows.some((r) => r.code)} onClick={() => downloadXlsx("egy-stem-certificates.xlsx", [certificateSheet(rows)])}><Download aria-hidden="true" />{t("cert.sheet")}</Button>
            <span className="small muted">{t("cert.sheetHint")}</span>
          </div>
          <div className="cert-add">
            <div className="stack">
              <h3>{t("cert.files")}</h3>
              <label
                className={`dropzone ${over ? "over" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setOver(true); }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) take(e.dataTransfer.files); }}
              >
                <input type="file" multiple className="sr-only" accept={TYPES} disabled={Boolean(busy)} onChange={(e) => { take([...e.target.files]); e.target.value = ""; }} />
                <span className="dropzone-text"><FileUp aria-hidden="true" />{busy || t("cert.drop")}</span>
              </label>
              <p className="small muted">{t("cert.filesHint")}</p>
            </div>
            <form className="stack" onSubmit={(e) => { e.preventDefault(); saveLinks(paste); }}>
              <h3>{t("cert.links")}</h3>
              <textarea className="textarea" dir="ltr" required aria-label={t("cert.links")} placeholder={"EG26-0001\thttps://ik.imagekit.io/..."} value={paste} onChange={(e) => setPaste(e.target.value)} />
              <p className="small muted">{t("cert.linksHint")}</p>
              <div><Button type="submit" disabled={Boolean(busy)}>{t("cert.saveLinks")}</Button></div>
            </form>
          </div>
          {lost.length > 0 && (
            <Notice tone="warn">
              {t("cert.lost")}
              <ul className="cert-lost">
                {lost.map((x) => (
                  <li key={x.file.name} className="row">
                    <bdi>{x.file.name}</bdi>
                    <select className="select" value="" disabled={Boolean(busy)} aria-label={x.file.name} onChange={(e) => { setLost((l) => l.filter((y) => y !== x)); upload([{ file: x.file, uid: e.target.value }]); }}>
                      <option value="" disabled>{t("cert.whose")}</option>
                      {rows.map((r) => <option key={r.uid} value={r.uid}>{nameOf(r)} {r.code}</option>)}
                    </select>
                  </li>
                ))}
              </ul>
            </Notice>
          )}
          {problems.length > 0 && <Notice tone="bad">{t("cert.problems")}<ul className="cert-lost">{problems.map((p) => <li key={p.line}><bdi className="wrap-any">{p.line}</bdi>: {p.text}</li>)}</ul></Notice>}
          <p className="small muted">{t("cert.count", { n: ready.length, all: rows.length, mb: mb(used) })}</p>
          <div className="stack" style={{ gap: 8 }}>
            <div className="row">
              <Button size="sm" disabled={Boolean(busy) || !chosen.some((uid) => !certs[uid].shared)} onClick={() => share(true)}><Send aria-hidden="true" />{t("cert.share", { n: chosen.length })}</Button>
              <Button size="sm" variant="secondary" disabled={Boolean(busy) || !chosen.some((uid) => certs[uid].shared)} onClick={() => share(false)}><EyeOff aria-hidden="true" />{t("cert.hide")}</Button>
            </div>
            <p className="small muted">{t("cert.shareHint")}</p>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col"><input type="checkbox" checked={allOn} disabled={Boolean(busy) || !ready.length} onChange={() => setPicked(allOn ? [] : ready)} aria-label={t("cert.pickAll")} /></th>{["info.name", "admin.status", "cert.link", "cert.file"].map((k) => <th key={k} scope="col">{t(k)}</th>)}<th><span className="sr-only">{t("cert.upload")}</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <Row
                    key={r.uid} r={r} c={certs[r.uid]} busy={Boolean(busy)}
                    picked={chosen.includes(r.uid)} onPick={() => setPicked((p) => (p.includes(r.uid) ? p.filter((x) => x !== r.uid) : [...p, r.uid]))}
                    onFile={(file) => file && upload([{ uid: r.uid, file }])} onLink={(input) => setLink(r, input)}
                    onRemove={() => window.confirm(t("cert.confirmRemove", { name: nameOf(r) })) && run(() => removeCertificate(certs[r.uid]))}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
