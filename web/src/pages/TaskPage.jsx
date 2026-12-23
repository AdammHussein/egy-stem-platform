import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { collection, doc, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { submissionId, taskStatus, toMillis } from "../lib/data";
import { Button, Empty, Field, Notice, PageSkeleton, Pill, useToast } from "../components/ui";
import Assistant from "../components/Assistant";
import { FilePicker, SubmittedFiles } from "../components/TaskFiles";
import { dropOldFiles, saveSubmissionFiles } from "../lib/submissionFiles";
import { touchActivity } from "../lib/activity";
import { react } from "../lib/zaki";
import { STATUS_TONE } from "../lib/course";

function TaskPage() {
  const { taskId } = useParams();
  const { t, fmtDate } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const task = useLive(doc(db, "tasks", taskId), `task-${taskId}`);
  const sub = useLive(
    query(collection(db, "submissions"), where("uid", "==", user.uid), where("taskId", "==", taskId)),
    `sub-${user.uid}-${taskId}`
  );
  const grade = useLive(
    query(collection(db, "grades"), where("uid", "==", user.uid), where("taskId", "==", taskId), where("published", "==", true)),
    `grade-${user.uid}-${taskId}`
  );
  const [link, setLink] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = sub.data?.[0];
  const g = grade.data?.[0];

  useEffect(() => {
    if (current) {
      setLink(current.link || "");
      setText(current.text || "");
      setFiles(current.files || []);
    }
  }, [current]);

  if (task.loading) return <PageSkeleton />;
  if (!task.data) return <div className="container page"><Empty>{t("err.permission")}</Empty></div>;

  const tk = task.data;
  const status = taskStatus(tk, current, g);
  const locked = current?.status === "graded";
  const BackIcon = document.documentElement.dir === "rtl" ? ArrowRight : ArrowLeft;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const l = link.trim();
    const tx = text.trim();
    const fix = (message) => {
      setError(message);
      react("fix");
    };
    if (!l && !tx && !files.length) return fix(t("task.needOne"));
    if (l && !/^https:\/\/\S+$/.test(l)) return fix(t("task.badLink"));
    setBusy(true);
    const id = submissionId(taskId, user.uid);
    const ref = doc(db, "submissions", id);
    let saved;
    try {
      saved = await saveSubmissionFiles({ uid: user.uid, taskId, courseId: tk.courseId }, files);
    } catch (err) {
      setBusy(false);
      return fix(t(err.message === "unreadable" ? "files.unreadable" : "err.generic"));
    }
    const work = { link: l || null, text: tx || null, files: saved };
    const write = async (late) => {
      if (current) await updateDoc(ref, { ...work, late, submittedAt: serverTimestamp() });
      else await setDoc(ref, { uid: user.uid, taskId, courseId: tk.courseId, ...work, status: "submitted", late, submittedAt: serverTimestamp() });
      dropOldFiles(id, current?.files || [], saved).catch(() => {});
    };
    const late = Date.now() > toMillis(tk.dueAt);
    try {
      await write(late);
      touchActivity(user.uid);
      toast(t("task.saved"));
      react(late ? "submittedLate" : "submitted");
    } catch {
      // Clock skew right at the deadline: the server decides "late", so try the other value once.
      try {
        await write(!late);
        toast(t("task.saved"));
        react(late ? "submitted" : "submittedLate");
      } catch {
        setError(t("err.generic"));
        react("error");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container page" style={{ maxWidth: 820 }}>
      <Link to={`/courses/${tk.courseId}`} className="btn ghost sm" style={{ marginBlockEnd: 12 }}>
        <BackIcon aria-hidden="true" />
        {t("watch.back")}
      </Link>
      <div className="stack-lg">
        <header className="stack" style={{ gap: 10 }}>
          <div className="row">
            <Pill tone={STATUS_TONE[status]}>{t(`status.${status}`)}</Pill>
            <span className="small muted">{t("course.due", { date: fmtDate(tk.dueAt) })}</span>
            <span className="small muted num">{t("task.maxScore", { n: tk.maxScore })}</span>
          </div>
          <h1><span>{tk.title}</span></h1>
          {tk.description && <p dir="auto" style={{ whiteSpace: "pre-wrap", maxWidth: "70ch" }}>{tk.description}</p>}
          {tk.links?.length > 0 && (
            <div className="stack" style={{ gap: 6 }}>
              <h2 style={{ fontSize: "1rem" }}>{t("task.resources")}</h2>
              <ul className="stack" style={{ gap: 4, listStyle: "none" }}>
                {tk.links.map((u) => (
                  <li key={u}>
                    <a className="link row" style={{ display: "inline-flex", gap: 6 }} href={u} target="_blank" rel="noreferrer noopener">
                      <ExternalLink aria-hidden="true" width={16} /> <span dir="ltr">{u}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </header>

        {g && (
          <section className="panel stack" aria-labelledby="grade-h">
            <div className="row-between">
              <h2 id="grade-h">{t("task.yourGrade")}</h2>
              <strong className="num" style={{ fontSize: "1.75rem" }}>{g.score} / {g.maxScore}</strong>
            </div>
            {g.feedback && (
              <div>
                <h3 className="small muted">{t("task.feedback")}</h3>
                <p dir="auto" style={{ whiteSpace: "pre-wrap" }}>{g.feedback}</p>
              </div>
            )}
          </section>
        )}

        <form className="panel stack" onSubmit={submit} aria-labelledby="sub-h">
          <div className="row-between">
            <h2 id="sub-h">{t("task.submitTitle")}</h2>
            {current?.submittedAt && <span className="tiny muted">{t("task.submittedAt", { date: fmtDate(current.submittedAt) })}</span>}
          </div>
          {locked && <Notice tone="ok">{t("task.lockedGraded")}</Notice>}
          {!locked && current && !g && <Notice>{t("task.waiting")}</Notice>}
          {error && <Notice tone="bad">{error}</Notice>}
          <Field label={t("task.link")}>
            <input className="input" type="url" dir="ltr" inputMode="url" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} disabled={locked} maxLength={500} />
          </Field>
          <Field label={t("task.text")}>
            <textarea className="textarea" value={text} onChange={(e) => setText(e.target.value)} disabled={locked} maxLength={5000} />
          </Field>
          {locked ? <SubmittedFiles submission={current} /> : <FilePicker value={files} onChange={setFiles} />}
          {!locked && (
            <div>
              <Button type="submit" loading={busy}>{current ? t("task.resubmit") : t("task.submit")}</Button>
            </div>
          )}
        </form>
      </div>
      <Assistant courseId={tk.courseId} />
    </div>
  );
}

export default TaskPage;
