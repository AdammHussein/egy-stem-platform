import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { collection, doc, getDoc, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { ArrowLeft, ArrowRight, Check, Timer, X } from "lucide-react";
import { db } from "../firebase/config";
import { errorMessage, savePass } from "../firebase/api";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { touchActivity } from "../lib/activity";
import { toMillis } from "../lib/data";
import { useLive } from "../lib/useFirestore";
import { useNow } from "../lib/useNow";
import { react } from "../lib/zaki";
import { quizEnds, quizOrder, quizRight, quizState } from "../../../shared/logic/quizImport.js";
import { Button, Empty, Notice, PageSkeleton, useToast } from "../components/ui";

function Clock({ ends, onEnd }) {
  const { t } = useI18n();
  const now = useNow(1000);
  const left = Math.max(0, Math.ceil((ends - now) / 1000));
  const done = useRef(false);
  useEffect(() => {
    if (left > 0 || done.current) return;
    done.current = true;
    onEnd();
  }, [left, onEnd]);
  const h = Math.floor(left / 3600);
  const text = `${h ? `${h}:` : ""}${String(Math.floor((left % 3600) / 60)).padStart(h ? 2 : 1, "0")}:${String(left % 60).padStart(2, "0")}`;
  return <span className="quiz-clock num" data-low={left <= 60} aria-label={t("quiz.left")}><Timer aria-hidden="true" /><span dir="ltr">{text}</span></span>;
}

/** The questions, once started. Every choice is saved as it's made, so a lost connection loses nothing. */
function Taking({ quiz, attempt }) {
  const { t } = useI18n();
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [answers, setAnswers] = useState(attempt.answers || {});
  const [busy, setBusy] = useState(false);
  const latest = useRef(answers);
  const timer = useRef(null);
  const ref = doc(db, "quizAttempts", attempt.id);
  const ends = quizEnds({ startedAt: toMillis(attempt.startedAt), durationMin: quiz.durationMin, dueAt: toMillis(quiz.dueAt) || null });

  useEffect(() => {
    getDoc(doc(db, "quizQuestions", quiz.id)).then((s) => setItems(s.data()?.items || []), () => setItems([]));
    return () => clearTimeout(timer.current);
  }, [quiz.id]);

  const pick = (i, k) => {
    latest.current = { ...latest.current, [i]: k };
    setAnswers(latest.current);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => updateDoc(ref, { answers: latest.current }).catch(() => {}), 700);
  };
  const submit = async () => {
    clearTimeout(timer.current);
    setBusy(true);
    try {
      await updateDoc(ref, { answers: latest.current, submittedAt: serverTimestamp() });
      react("quizDone");
      touchActivity(attempt.uid);
    } catch (err) {
      toast(errorMessage(err, t));
      setBusy(false);
    }
  };

  if (!items) return <PageSkeleton />;
  const count = Object.keys(answers).length;
  // Each student's own order. Answers are kept by the questions' own numbers, so marking doesn't notice.
  const order = quizOrder(items, quiz.shuffle ? attempt.id : null);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (count === items.length || window.confirm(t("quiz.missing", { n: items.length - count }))) submit();
      }}
    >
      <div className="quiz-bar">
        <span className="num" role="status">{t("quiz.answered", { n: count, of: items.length })}</span>
        {ends && <Clock ends={ends} onEnd={submit} />}
      </div>
      {order.map(({ i, options }, n) => (
        <fieldset key={i} className="panel quiz-q">
          <legend className="num">{t("quiz.question", { n: n + 1 })}</legend>
          <p dir="auto">{items[i].q}</p>
          {options.map((k) => (
            <label key={k} className="quiz-pick">
              <input type="radio" name={`q${i}`} checked={answers[i] === k} disabled={busy} onChange={() => pick(i, k)} />
              <span dir="auto">{items[i].options[k]}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <div><Button type="submit" loading={busy}>{t("quiz.submit")}</Button></div>
    </form>
  );
}

/** After it closed for everybody: what they chose beside what is right. */
function Review({ quiz, attempt }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  useEffect(() => {
    let gone = false;
    Promise.all(["quizQuestions", "quizKeys"].map((c) => getDoc(doc(db, c, quiz.id)))).then(
      ([q, k]) => !gone && setData({ items: q.data()?.items || [], answers: k.data()?.answers || [] }),
      () => !gone && setData({ items: [], answers: [] })
    );
    return () => { gone = true; };
  }, [quiz.id]);
  if (!data) return <PageSkeleton />;
  if (!data.items.length) return null;
  const mine = attempt.answers || {};
  return (
    <section className="stack" aria-labelledby="review-h">
      <div className="row-between">
        <h2 id="review-h">{t("quiz.yourAnswers")}</h2>
        <strong className="num">{t("quiz.score", { n: quizRight(mine, data.answers), of: data.items.length })}</strong>
      </div>
      {quizOrder(data.items, quiz.shuffle ? attempt.id : null).map(({ i, options }, n) => (
        <div key={i} className="panel quiz-q">
          <span className="small muted num">{t("quiz.question", { n: n + 1 })}</span>
          <p dir="auto">{data.items[i].q}</p>
          {options.map((k) => {
            const right = data.answers[i] === k;
            const chosen = mine[i] === k;
            return (
              <div key={k} className="quiz-pick shown" data-mark={right ? "right" : chosen ? "wrong" : undefined}>
                {right ? <Check aria-hidden="true" /> : chosen ? <X aria-hidden="true" /> : <span className="quiz-gap" />}
                <span dir="auto">{data.items[i].options[k]}</span>
                {(right || chosen) && <span className="small quiz-said">{t(right && chosen ? "quiz.youRight" : right ? "quiz.theRight" : "quiz.youChose")}</span>}
              </div>
            );
          })}
          {mine[i] === undefined && <p className="small muted" style={{ fontWeight: 400 }}>{t("quiz.noAnswer")}</p>}
        </div>
      ))}
    </section>
  );
}

/** A finished quiz that opens a lecture: asks for the pass once, and says how it went. */
function PassResult({ quiz, attempt, settled }) {
  const { t } = useI18n();
  const id = attempt.id;
  const pass = useLive(doc(db, "quizPasses", id), `pass-${id}`);
  const lectures = useLive(query(collection(db, "sessions"), where("courseId", "==", quiz.courseId), where("needsQuiz", "==", quiz.id)), `waits-${quiz.id}`);
  const [failed, setFailed] = useState(false);
  // A pass still being asked for shows up here at once, without its time. Only the database's own answer counts.
  const passed = Boolean(pass.data?.at);
  const asked = useRef(false);
  const ask = settled && !pass.loading && !pass.data;
  useEffect(() => {
    if (!ask || asked.current) return;
    asked.current = true;
    // The database marks it against the answers and refuses if they fall short.
    savePass(quiz, attempt.uid).catch((err) => setFailed(/permission-denied/.test(err.code)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, id]);
  const next = lectures.data?.[0];
  if (!next) return null;
  if (passed) return <Notice tone="ok" action={<Link className="btn primary sm" to={`/watch/${next.id}`}>{t("quiz.goNext")}</Link>}>{t("quiz.passed", { title: next.title })}</Notice>;
  return failed ? <Notice tone="warn">{t("quiz.failed", { n: quiz.pass, title: next.title })}</Notice> : null;
}

export default function Quiz() {
  const { quizId } = useParams();
  const { t, fmtDate } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const now = useNow(15_000);
  const [busy, setBusy] = useState(false);
  const id = `${quizId}_${user.uid}`;
  const quiz = useLive(doc(db, "quizzes", quizId), `quiz-${quizId}`);
  const attempt = useLive(doc(db, "quizAttempts", id), `attempt-${id}`);
  if (quiz.loading || attempt.loading) return <PageSkeleton />;
  const q = quiz.data;
  if (!q) return <div className="container page"><Empty>{t("err.permission")}</Empty></div>;
  const a = attempt.data;
  const state = quizState({ openAt: toMillis(q.openAt), dueAt: toMillis(q.dueAt) }, now);
  const ends = a && quizEnds({ startedAt: toMillis(a.startedAt) || now, durationMin: q.durationMin, dueAt: toMillis(q.dueAt) || null });
  const over = a && (a.submittedAt || (ends && now > ends + 5000));
  // A minute of grace for answers still on their way (the same as in the rules).
  const settled = Boolean(a && (a.submittedAt || (ends && now > ends + 65_000)));
  const reviewing = over && q.review && q.dueAt && now > toMillis(q.dueAt) + 65_000;
  const BackIcon = document.documentElement.dir === "rtl" ? ArrowRight : ArrowLeft;

  const start = async () => {
    setBusy(true);
    try {
      await setDoc(doc(db, "quizAttempts", id), { uid: user.uid, quizId, courseId: q.courseId, answers: {}, startedAt: serverTimestamp(), submittedAt: null });
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container page" style={{ maxWidth: 820 }}>
      <Link to={`/courses/${q.courseId}`} className="btn ghost sm" style={{ marginBlockEnd: 12 }}><BackIcon aria-hidden="true" />{t("watch.back")}</Link>
      <div className="page-head"><h1>{q.title}</h1></div>
      {over ? (
        <div className="stack-lg">
          <Notice tone="ok">{t(a.submittedAt ? "quiz.sent" : "quiz.sentByTime")} {q.slot > 0 && t("quiz.whenGraded")}</Notice>
          {q.pass && <PassResult quiz={q} attempt={a} settled={settled} />}
          {reviewing ? <Review quiz={q} attempt={a} /> : q.review && <p className="muted">{t("quiz.reviewSoon", { date: fmtDate(q.dueAt) })}</p>}
        </div>
      ) : a && !a.startedAt ? (
        <PageSkeleton />
      ) : a ? (
        <Taking quiz={q} attempt={a} />
      ) : state !== "open" ? (
        <Notice tone="warn">{t(state === "soon" ? "quiz.soon" : "quiz.closed", { date: fmtDate(state === "soon" ? q.openAt : q.dueAt) })}</Notice>
      ) : (
        <div className="panel stack">
          <ul className="stack" style={{ gap: 6, paddingInlineStart: 20 }}>
            <li className="num">{t("quiz.count", { n: q.count })}</li>
            {q.durationMin && <li className="num">{t("quiz.timed", { n: q.durationMin })}</li>}
            {q.dueAt && <li>{t("quiz.until", { date: fmtDate(q.dueAt) })}</li>}
            {q.pass && <li className="num">{t("quiz.mustPass", { n: q.pass })}</li>}
            <li>{t("quiz.once")}</li>
          </ul>
          <div><Button loading={busy} onClick={start}>{t("quiz.start")}</Button></div>
        </div>
      )}
    </div>
  );
}
