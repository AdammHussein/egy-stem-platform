import { useState } from "react";
import { Timestamp, collection, deleteDoc, doc, orderBy, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { FileText, Lock, Pencil, PlayCircle, Plus, Radio, Trash2 } from "lucide-react";
import { fromLocalInput, toLocalInput, toMillis } from "../../lib/data";
import { isYoutubeVideo, parseLiveUrl, youtubeVideoId } from "../../lib/live";
import { db } from "../../firebase/config";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { Button, Empty, Field, Pill, useToast } from "../../components/ui";
import { HandoutsEditor } from "../../components/Handouts";
import { postNews, newsId } from "../../lib/news";
import { moveToTrash } from "../../lib/trash";
import { errorMessage } from "../../firebase/api";

function SessionForm({ courseId, initial, videos, nextOrder, onClose }) {
  const { t } = useI18n();
  const toast = useToast();
  const existingLink = useLive(initial ? doc(db, "liveLinks", initial.id) : null, initial ? `live-${initial.id}` : null);
  if (initial && existingLink.loading) return <div className="panel"><span className="muted">…</span></div>;
  return <SessionFormInner {...{ courseId, initial, videos, nextOrder, onClose, t, toast }} linkUrl={existingLink.data?.url || ""} />;
}

function SessionFormInner({ courseId, initial, videos, nextOrder, onClose, t, toast, linkUrl }) {
  const [f, setF] = useState({
    title: initial?.title || "",
    description: initial?.description || "",
    order: initial?.order ?? nextOrder,
    videoId: isYoutubeVideo(initial?.videoId) ? "" : initial?.videoId || "",
    durationMin: initial?.durationMin || 0,
    liveAt: initial?.liveAt ? toLocalInput(initial.liveAt) : "",
    liveDurationMin: initial?.liveDurationMin || 120,
    liveUrl: linkUrl,
  });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const parsed = f.liveUrl.trim() ? parseLiveUrl(f.liveUrl) : null;
  const badLink = Boolean(f.liveUrl.trim()) && !parsed;
  const needsTime = Boolean(parsed) && parsed.provider !== "youtube" && !f.liveAt; // Zoom/Meet links are live only

  const save = async (e) => {
    e.preventDefault();
    if (!f.title.trim() || badLink || needsTime) return;
    setBusy(true);
    const data = {
      courseId,
      title: f.title.trim().slice(0, 140),
      description: f.description.slice(0, 3000),
      order: Number(f.order) || 0,
      videoId: f.videoId || null,
      durationMin: Number(f.durationMin) || 0,
      liveAt: f.liveAt ? Timestamp.fromDate(fromLocalInput(f.liveAt)) : null,
      liveDurationMin: Math.min(600, Math.max(15, Math.round(Number(f.liveDurationMin) || 120))),
    };
    try {
      const ref = initial ? doc(db, "sessions", initial.id) : doc(collection(db, "sessions"));
      const id = ref.id;
      const ytId = youtubeVideoId(id);
      if (!data.videoId && parsed?.provider === "youtube") data.videoId = ytId;
      if (data.videoId === ytId) {
        await setDoc(doc(db, "videos", ytId), { courseId, title: data.title, createdAt: serverTimestamp() });
      }
      if (initial) await updateDoc(ref, data);
      else await setDoc(ref, data);
      if (isYoutubeVideo(initial?.videoId) && data.videoId !== ytId) await deleteDoc(doc(db, "videos", ytId));
      // The link is stored apart from the public session doc, readable only by enrolled students.
      const linkRef = doc(db, "liveLinks", id);
      if (parsed) {
        await setDoc(linkRef, { courseId, provider: parsed.provider, url: parsed.url, youtubeId: parsed.youtubeId, updatedAt: serverTimestamp() });
      } else if (linkUrl) {
        await deleteDoc(linkRef);
      }
      // Students hear about a new class time, a new recording or a new lecture, not about other edits.
      const liveAt = data.liveAt?.toMillis() || 0;
      const tell = (kind, more) => postNews({ courseId, kind, refId: id, sessionId: id, title: data.title, ...more });
      if (liveAt > Date.now() && liveAt !== toMillis(initial?.liveAt)) tell("live", { at: liveAt, minutes: data.liveDurationMin });
      else if (data.videoId && data.videoId !== initial?.videoId && !(liveAt > Date.now())) tell("video", { minutes: data.durationMin || null });
      else if (!initial) tell("session", { minutes: data.durationMin || null });
      onClose();
    } catch {
      toast(t("err.generic"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel stack" onSubmit={save}>
      <div className="form-grid">
        <Field label={t("teach.title_")} className="full">
          <input className="input" value={f.title} onChange={set("title")} maxLength={140} required />
        </Field>
        <Field label={t("teach.order")}>
          <input className="input num" type="number" min="0" value={f.order} onChange={set("order")} />
        </Field>
        <Field label={t("common.minutes", { n: "" }).trim()}>
          <input className="input num" type="number" min="0" value={f.durationMin} onChange={set("durationMin")} />
        </Field>
        <Field label={t("teach.video")} hint="video/encode.mjs --register">
          <select className="select" value={f.videoId} onChange={set("videoId")}>
            <option value="">{t("teach.noVideoOpt")}</option>
            {videos.filter((v) => !isYoutubeVideo(v.id)).map((v) => <option key={v.id} value={v.id}>{v.title || v.id}</option>)}
          </select>
        </Field>
        <fieldset className="full form-grid" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="small" style={{ fontWeight: 600, marginBlockEnd: 4 }}>{t("live.section")}</legend>
          <Field label={t("live.when")}>
            <input className="input num" type="datetime-local" value={f.liveAt} onChange={set("liveAt")} />
          </Field>
          <Field label={t("live.length")}>
            <input className="input num" type="number" min="15" max="600" step="15" value={f.liveDurationMin} onChange={set("liveDurationMin")} />
          </Field>
          <Field label={t("live.link")} hint={badLink ? t("live.badLink") : needsTime ? t("live.needsTime") : parsed ? t(`live.via.${parsed.provider}`) : t("live.linkHint")} className="full">
            <input className="input" type="url" dir="ltr" placeholder="https://youtu.be/…" value={f.liveUrl} onChange={set("liveUrl")} aria-invalid={badLink || needsTime} />
          </Field>
        </fieldset>
        <Field label={t("teach.description")} className="full">
          <textarea className="textarea" value={f.description} onChange={set("description")} maxLength={3000} />
        </Field>
      </div>
      <div className="row">
        <Button type="submit" loading={busy}>{t("teach.save")}</Button>
        <Button type="button" variant="ghost" onClick={onClose}>{t("teach.cancel")}</Button>
      </div>
    </form>
  );
}

function Attendance({ courseId, sessionId }) {
  const { t } = useI18n();
  const q = query(collection(db, "attendance"), where("courseId", "==", courseId), where("sessionId", "==", sessionId));
  const list = useLive(q, `att-${sessionId}`).data || [];
  if (list.length === 0) return null;
  const avg = Math.round(list.reduce((n, a) => n + (a.minutes || 0), 0) / list.length);
  return <span className="tiny muted num">{t("live.attended", { n: list.length, min: avg })}</span>;
}

export default function SessionsTab({ courseId }) {
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const sessions = useLive(query(collection(db, "sessions"), where("courseId", "==", courseId), orderBy("order")), `sessions-${courseId}`);
  const videos = useLive(query(collection(db, "videos"), where("courseId", "==", courseId)), `t-videos-${courseId}`);
  const [editing, setEditing] = useState(null);
  const [filesOf, setFilesOf] = useState(null);
  const list = sessions.data || [];

  const remove = async (s) => {
    if (!window.confirm(`${t("teach.delete")}: ${s.title}?`)) return;
    try {
      await moveToTrash({
        kind: "session", title: s.title, courseId, news: ["live", "session", "video"].map((k) => newsId(k, s.id)),
        paths: [`sessions/${s.id}`, `liveLinks/${s.id}`, ...(isYoutubeVideo(s.videoId) ? [`videos/${s.videoId}`] : [])],
      });
      toast(t("bin.moved"));
    } catch (err) {
      toast(errorMessage(err, t));
    }
  };

  return (
    <div className="stack">
      {editing ? (
        <SessionForm
          courseId={courseId}
          initial={editing === "new" ? null : editing}
          videos={videos.data || []}
          nextOrder={(list.at(-1)?.order || 0) + 1}
          onClose={() => setEditing(null)}
        />
      ) : (
        <div><Button onClick={() => setEditing("new")}><Plus aria-hidden="true" />{t("teach.newSession")}</Button></div>
      )}
      <div className="panel flush">
        {list.length === 0 ? (
          <Empty icon={PlayCircle}>{t("course.noVideo")}</Empty>
        ) : (
          <ol className="session-list">
            {list.map((s) => (
              <li key={s.id}>
                <span className="session-num num" aria-hidden="true">{s.order}</span>
                <div>
                  <strong>{s.title}</strong>
                  <div className="row tiny">
                    {s.videoId ? <Pill tone="ok">{isYoutubeVideo(s.videoId) ? "YouTube" : s.videoId}</Pill> : <Pill tone="warn">{t("teach.noVideoOpt")}</Pill>}
                    {s.liveAt && <Pill tone="info" icon={false}><Radio aria-hidden="true" width={14} /> {fmtDate(s.liveAt)}</Pill>}
                    {s.needsQuiz && <Pill tone="info" icon={false}><Lock aria-hidden="true" width={14} /> {t("gate.waits")}</Pill>}
                    {s.liveAt && <Attendance courseId={courseId} sessionId={s.id} />}
                  </div>
                </div>
                <div className="row" style={{ gap: 4 }}>
                  <Button size="sm" variant="secondary" aria-expanded={filesOf === s.id} onClick={() => setFilesOf(filesOf === s.id ? null : s.id)}><FileText aria-hidden="true" />{t("handouts.title")}{s.handouts > 0 && <span className="num">{s.handouts}</span>}</Button>
                  <button type="button" className="icon-btn" aria-label={`${t("teach.edit")}: ${s.title}`} onClick={() => setEditing(s)}><Pencil aria-hidden="true" /></button>
                  <button type="button" className="icon-btn" aria-label={`${t("teach.delete")}: ${s.title}`} onClick={() => remove(s)}><Trash2 aria-hidden="true" /></button>
                </div>
                {filesOf === s.id && <div style={{ gridColumn: "2 / -1" }}><HandoutsEditor session={s} /></div>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
