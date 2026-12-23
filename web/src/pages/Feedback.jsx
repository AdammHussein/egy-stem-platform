import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { collection, doc, query, where } from "firebase/firestore";
import { BookOpen } from "lucide-react";
import { db } from "../firebase/config";
import { errorMessage, saveFeedback } from "../firebase/api";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { Button, Empty, Field, Notice, PageSkeleton, useToast } from "../components/ui";
import Zaki from "../components/Zaki";

const MOOD = ["idle", "thinking", "thinking", "hello", "happy", "celebrate"];

/** One student's opinion of one course. Name, phone and school are already in their record, so it doesn't ask. */
export default function Feedback() {
  const { t, L } = useI18n();
  const { user } = useAuth();
  const [params] = useSearchParams();
  const mine = useLive(query(collection(db, "enrollments"), where("uid", "==", user.uid)), `enr-${user.uid}`);
  const courses = useLive(query(collection(db, "courses"), where("published", "==", true)), "courses-published");
  const [picked, setPicked] = useState(params.get("course") || "");
  if (mine.loading || courses.loading) return <PageSkeleton />;
  const ids = (mine.data || []).map((e) => e.courseId);
  const list = (courses.data || []).filter((c) => ids.includes(c.id));
  if (!list.length) return <div className="container page"><Empty icon={BookOpen} action={<Link className="btn primary" to="/courses">{t("dash.browse")}</Link>}>{t("feed.noCourse")}</Empty></div>;
  const courseId = list.some((c) => c.id === picked) ? picked : list[0].id;
  return (
    <FeedbackForm key={courseId} uid={user.uid} courseId={courseId} mode={mine.data.find((e) => e.courseId === courseId)?.mode || ""}>
      {list.length > 1 && (
        <Field label={t("out.var.Course")}>
          <select className="select" value={courseId} onChange={(e) => setPicked(e.target.value)}>
            {list.map((c) => <option key={c.id} value={c.id}>{L(c.title)}</option>)}
          </select>
        </Field>
      )}
    </FeedbackForm>
  );
}

function FeedbackForm({ uid, courseId, mode, children }) {
  const { t } = useI18n();
  const toast = useToast();
  const saved = useLive(doc(db, "feedback", `${courseId}_${uid}`), `feedback-${courseId}-${uid}`);
  const [edit, setEdit] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (saved.loading) return <PageSkeleton />;
  const f = { rating: 0, mode, text: "", ...saved.data, ...edit };
  const set = (k, v) => setEdit((x) => ({ ...x, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!f.rating || !f.mode || !f.text.trim()) return setError(t("feed.need"));
    setBusy(true);
    try {
      await saveFeedback({ uid, courseId, rating: f.rating, mode: f.mode, text: f.text.trim() });
      setEdit({});
      window.scrollTo({ top: 0 });
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container page">
      <div className="ask-grid">
        <aside className="ask-side board">
          <Zaki mood={MOOD[f.rating]} className="ask-bot" />
          <h1>{t("feed.title")}</h1>
          <p>{t("feed.lead")}</p>
        </aside>
        <form className="panel stack ask-form" onSubmit={submit} noValidate>
          {saved.data && <Notice tone="ok">{t("feed.sent")}</Notice>}
          {error && <Notice tone="bad">{error}</Notice>}
          {children}
          <fieldset className="rate">
            <legend>{t("feed.rating")}</legend>
            <div className="rate-lamps">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} data-lit={n <= f.rating}>
                  <input type="radio" name="rating" value={n} checked={f.rating === n} onChange={() => set("rating", n)} />
                  <span className="num">{n}</span>
                </label>
              ))}
            </div>
            <div className="rate-ends small muted"><span>{t("feed.low")}</span><span>{t("feed.high")}</span></div>
          </fieldset>
          <fieldset className="rate">
            <legend>{t("feed.mode")}</legend>
            <div className="days">
              {["online", "full"].map((m) => <button key={m} type="button" aria-pressed={f.mode === m} onClick={() => set("mode", m)}>{t(`feed.${m}`)}</button>)}
            </div>
          </fieldset>
          <Field label={t("feed.text")} hint={t("feed.textHint")}>
            <textarea className="textarea" dir="auto" maxLength={3000} value={f.text} onChange={(e) => set("text", e.target.value)} />
          </Field>
          <p className="small muted">{t("feed.who")}</p>
          <div><Button type="submit" loading={busy}>{t(saved.data ? "join.update" : "feed.send")}</Button></div>
        </form>
      </div>
    </div>
  );
}
