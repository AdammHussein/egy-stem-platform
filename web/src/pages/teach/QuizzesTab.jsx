import { useState } from "react";
import { collection, deleteDoc, doc, getDoc, orderBy, query, where } from "firebase/firestore";
import { ClipboardPaste, FileUp, ListChecks, LockOpen, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { db } from "../../firebase/config";
import { errorMessage, savePass, saveQuiz, saveQuizScores } from "../../firebase/api";
import { newsId, postNews } from "../../lib/news";
import { moveToTrash } from "../../lib/trash";
import { useI18n } from "../../i18n/I18nProvider";
import { fromLocalInput, toLocalInput, toMillis } from "../../lib/data";
import { useLive } from "../../lib/useFirestore";
import { useNow } from "../../lib/useNow";
import { useNoStrayDrops } from "../../lib/useNoStrayDrops";
import { readQuizFile } from "../../lib/readQuizFile";
import { MAX_OPTIONS, MAX_QUESTIONS, parseQuiz, questionProblem, quizEnds, quizPassed, quizPoints, quizRight } from "../../../../shared/logic/quizImport.js";
import { scoringOf } from "../../../../shared/logic/score.js";
import { Button, Empty, Field, Notice, Pill, Skeleton, useToast } from "../../components/ui";
import { useStudents } from "./useStudents";

const EXAMPLE = `1) Which pin blinks the built-in LED?
A) 7
B) 13
C) A0
Answer: B

2) المقاومة بتعمل إيه في الدايرة؟
أ) تقلل التيار
ب) تزود التيار
الإجابة: أ

3) الحساس بيقيس الحاجات اللي حواليه (صح / خطأ)
الإجابة: صح`;

/** Word, PDF or pasted text -> questions, added to the ones already there. */
function Import({ onItems, first }) {
  const { t } = useI18n();
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  useNoStrayDrops();
  const convert = (raw) => {
    const items = parseQuiz(raw).filter((x) => x.options.length || x.q.length > 3);
    const ready = items.filter((x) => !questionProblem(x)).length;
    if (!items.some((x) => x.options.length)) return setNote({ tone: "bad", text: t("quiz.nothing") });
    setNote({ tone: ready === items.length ? "ok" : "warn", text: t("quiz.found", { n: items.length, ready }) });
    onItems(items);
    setPasting(false);
    return setText("");
  };
  const take = async (file) => {
    if (!file) return;
    setBusy(true);
    setNote(null);
    try {
      convert(await readQuizFile(file));
    } catch (err) {
      setNote({ tone: "bad", text: t(["type", "size", "scanned"].includes(err.message) ? `quiz.file.${err.message}` : "quiz.file.unreadable") });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack" style={{ gap: 12 }}>
      <label
        className={`dropzone slim ${over ? "over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}
      >
        <input type="file" className="sr-only" accept=".docx,.pdf,.txt" disabled={busy} onChange={(e) => { take(e.target.files[0]); e.target.value = ""; }} />
        <span className="dropzone-text"><FileUp aria-hidden="true" />{busy ? t("quiz.reading") : t(first ? "quiz.drop" : "quiz.dropMore")}</span>
      </label>
      <div className="row">
        <Button type="button" size="sm" variant="secondary" aria-expanded={pasting} onClick={() => setPasting(!pasting)}><ClipboardPaste aria-hidden="true" />{t("quiz.paste")}</Button>
      </div>
      {pasting && (
        <div className="stack" style={{ gap: 8 }}>
          <textarea className="textarea" dir="auto" rows="10" value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE} aria-label={t("quiz.paste")} />
          <div className="row">
            <Button type="button" size="sm" disabled={!text.trim()} onClick={() => convert(text)}>{t("quiz.turn")}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setText(EXAMPLE)}>{t("quiz.example")}</Button>
          </div>
        </div>
      )}
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
    </div>
  );
}

function QuestionEditor({ x, n, onChange, onRemove }) {
  const { t } = useI18n();
  const problem = questionProblem(x);
  const option = (i, v) => onChange({ ...x, options: x.options.map((o, k) => (k === i ? v : o)) });
  const drop = (i) => onChange({ ...x, options: x.options.filter((_, k) => k !== i), answer: x.answer === i ? null : x.answer > i ? x.answer - 1 : x.answer });
  return (
    <fieldset className="quiz-edit" data-problem={problem || undefined}>
      <legend className="num">{t("quiz.question", { n })}</legend>
      <textarea className="textarea" dir="auto" rows="2" maxLength={1000} aria-label={t("quiz.question", { n })} value={x.q} onChange={(e) => onChange({ ...x, q: e.target.value })} />
      {x.options.map((o, i) => (
        <div key={i} className="quiz-option">
          <input type="radio" name={`right-${n}`} checked={x.answer === i} onChange={() => onChange({ ...x, answer: i })} aria-label={t("quiz.rightIs", { n: i + 1 })} />
          <input className="input" dir="auto" maxLength={300} value={o} aria-label={t("quiz.option", { n: i + 1 })} onChange={(e) => option(i, e.target.value)} />
          <button type="button" className="icon-btn" aria-label={`${t("teach.delete")}: ${t("quiz.option", { n: i + 1 })}`} onClick={() => drop(i)}><X aria-hidden="true" /></button>
        </div>
      ))}
      <div className="row-between">
        <span className="row">
          {x.options.length < MAX_OPTIONS && <Button type="button" size="sm" variant="ghost" onClick={() => onChange({ ...x, options: [...x.options, ""] })}><Plus aria-hidden="true" />{t("quiz.addOption")}</Button>}
          {problem && <Pill tone="warn">{t(`quiz.need.${problem}`)}</Pill>}
        </span>
        <button type="button" className="icon-btn" aria-label={`${t("teach.delete")}: ${t("quiz.question", { n })}`} onClick={onRemove}><Trash2 aria-hidden="true" /></button>
      </div>
    </fieldset>
  );
}

function QuizForm({ courseId, scoring, initial, sessions, taken, started, onClose }) {
  const { t } = useI18n();
  const toast = useToast();
  const opened = initial ? sessions.filter((s) => s.needsQuiz === initial.id).map((s) => s.id) : [];
  const [f, setF] = useState(() => ({
    title: initial?.title || "", slot: initial?.slot ?? taken, durationMin: initial?.durationMin ?? "",
    openAt: initial?.openAt ? toLocalInput(initial.openAt) : "", dueAt: initial?.dueAt ? toLocalInput(initial.dueAt) : "", published: initial?.published || false,
    shuffle: initial ? Boolean(initial.shuffle) : true, review: Boolean(initial?.review), pass: initial?.pass ?? 60, opens: opened[0] || "", sessionId: initial?.sessionId || "",
  }));
  const [items, setItems] = useState(initial?.items || []);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const bad = items.filter((x) => questionProblem(x)).length;
  const badDates = f.openAt && f.dueAt && f.openAt >= f.dueAt;

  const save = async (e) => {
    e.preventDefault();
    if (!f.title.trim() || !items.length || badDates) return;
    if (f.published && bad) return toast(t("quiz.fixFirst", { n: bad }));
    setBusy(true);
    try {
      const quizId = await saveQuiz({
        id: initial?.id, courseId, title: f.title.slice(0, 140), slot: Number(f.slot), published: f.published, items,
        durationMin: f.durationMin === "" ? null : Math.min(300, Math.max(1, Math.round(Number(f.durationMin) || 1))),
        openAt: f.openAt ? fromLocalInput(f.openAt).getTime() : null, dueAt: f.dueAt ? fromLocalInput(f.dueAt).getTime() : null,
        shuffle: f.shuffle, review: f.review && Boolean(f.dueAt), opens: f.opens || null, opened, sessionId: f.sessionId || null,
        pass: f.opens ? Math.min(100, Math.max(1, Math.round(Number(f.pass) || 60))) : null,
      });
      if (f.published && !initial?.published) {
        postNews({ courseId, kind: "quiz", refId: quizId, title: f.title, at: f.dueAt ? fromLocalInput(f.dueAt).getTime() : null, count: items.length, minutes: Number(f.durationMin) || null });
      }
      toast(t("dash.saved"));
      onClose();
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel stack" onSubmit={save}>
      {started > 0 && <Notice tone="warn">{t("quiz.started", { n: started })}</Notice>}
      <div className="form-grid">
        <Field label={t("teach.title_")} className="full"><input className="input" value={f.title} onChange={set("title")} maxLength={140} required /></Field>
        <Field label={t("quiz.place")}>
          <select className="select" value={f.slot} onChange={set("slot")}>
            {Array.from({ length: scoring.quizCount }, (_, i) => <option key={i} value={i + 1}>{t("quiz.placeN", { n: i + 1, p: scoring.quizPoints })}</option>)}
            <option value={0}>{t("quiz.practice")}</option>
          </select>
        </Field>
        <Field label={t("quiz.minutes")} hint={t("quiz.minutesHint")}><input className="input num" type="number" min="1" max="300" value={f.durationMin} onChange={set("durationMin")} /></Field>
        <Field label={t("quiz.opens")}><input className="input num" type="datetime-local" value={f.openAt} onChange={set("openAt")} /></Field>
        <Field label={t("quiz.closes")} error={badDates && t("quiz.badDates")}><input className="input num" type="datetime-local" value={f.dueAt} onChange={set("dueAt")} /></Field>
        <Field label={t("teach.session")} hint={t("lecture.belongs")}>
          <select className="select" value={f.sessionId} onChange={set("sessionId")}>
            <option value="">{t("teach.anySession")}</option>
            {sessions.map((s) => <option key={s.id} value={s.id}>{s.order}. {s.title}</option>)}
          </select>
        </Field>
        <Field label={t("quiz.opensLecture")} hint={t(f.opens && !f.published ? "quiz.opensDraft" : "quiz.opensHint")}>
          <select className="select" value={f.opens} onChange={set("opens")}>
            <option value="">{t("quiz.opensNone")}</option>
            {sessions.filter((s) => !s.needsQuiz || opened.includes(s.id)).map((s) => <option key={s.id} value={s.id}>{s.order}. {s.title}</option>)}
          </select>
        </Field>
        {f.opens && <Field label={t("quiz.pass")}><input className="input num" type="number" min="1" max="100" required value={f.pass} onChange={set("pass")} /></Field>}
      </div>
      <div className="stack" style={{ gap: 8 }}>
        <label className="check"><input type="checkbox" checked={f.shuffle} onChange={set("shuffle")} /><span>{t("quiz.shuffle")}<small className="hint" style={{ display: "block" }}>{t("quiz.shuffleHint")}</small></span></label>
        <label className="check"><input type="checkbox" checked={f.review && Boolean(f.dueAt)} disabled={!f.dueAt} onChange={set("review")} /><span>{t("quiz.review")}<small className="hint" style={{ display: "block" }}>{t(f.dueAt ? "quiz.reviewHint" : "quiz.reviewNeeds")}</small></span></label>
      </div>
      <Import first={!items.length} onItems={(more) => setItems((x) => [...x, ...more].slice(0, MAX_QUESTIONS))} />
      {items.length > 0 && <p className="small muted">{t("quiz.check")}</p>}
      {items.map((x, i) => <QuestionEditor key={i} x={x} n={i + 1} onChange={(v) => setItems((l) => l.map((y, k) => (k === i ? v : y)))} onRemove={() => setItems((l) => l.filter((_, k) => k !== i))} />)}
      <div><Button type="button" size="sm" variant="secondary" disabled={items.length >= MAX_QUESTIONS} onClick={() => setItems((l) => [...l, { q: "", options: ["", ""], answer: null }])}><Plus aria-hidden="true" />{t("quiz.addQuestion")}</Button></div>
      <label className="check"><input type="checkbox" checked={f.published} onChange={set("published")} /><span>{t("quiz.publish")}</span></label>
      <div className="row">
        <Button type="submit" loading={busy} disabled={busy || !items.length}>{t("teach.save")}</Button>
        <Button type="button" variant="ghost" onClick={onClose}>{t("teach.cancel")}</Button>
      </div>
    </form>
  );
}

/** Who took it, marked here from the answer key. Marks go to the score sheet when the instructor says so. */
function Results({ courseId, quiz, scoring, opens }) {
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const now = useNow(30_000);
  const [busy, setBusy] = useState(false);
  const { students } = useStudents(courseId);
  const key = useLive(doc(db, "quizKeys", quiz.id), `quiz-key-${quiz.id}`);
  const tries = useLive(query(collection(db, "quizAttempts"), where("courseId", "==", courseId), where("quizId", "==", quiz.id)), `quiz-tries-${quiz.id}`);
  const passes = useLive(opens ? query(collection(db, "quizPasses"), where("courseId", "==", courseId), where("quizId", "==", quiz.id)) : null, opens ? `quiz-passes-${quiz.id}` : null);
  if (key.loading || tries.loading || passes.loading) return <Skeleton h={120} />;
  const answers = key.data?.answers || [];
  const max = quiz.slot ? scoring.quizPoints : null;
  const through = new Set((passes.data || []).map((p) => p.uid));
  const by = Object.fromEntries((tries.data || []).map((a) => [a.uid, a]));
  const rows = students.map((s) => {
    const a = by[s.uid];
    const ends = a && quizEnds({ startedAt: toMillis(a.startedAt), durationMin: quiz.durationMin, dueAt: toMillis(quiz.dueAt) || null });
    const done = Boolean(a?.submittedAt) || (Boolean(ends) && now > ends);
    const right = done ? quizRight(a.answers, answers) : null;
    return { ...s, a, done, right, open: through.has(s.uid) || (done && quizPassed(right, answers.length, quiz.pass)), points: done && max ? quizPoints(right, answers.length, max) : null };
  });
  const finished = rows.filter((r) => r.done);
  const run = async (fn, said) => {
    setBusy(true);
    try {
      await fn();
      toast(said);
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack" style={{ padding: 16, gap: 12 }}>
      <div className="row-between">
        <span className="small muted num">{t("quiz.taken", { n: finished.length, of: rows.length })}</span>
        {max && finished.length > 0 && <Button size="sm" loading={busy} onClick={() => run(() => saveQuizScores(courseId, quiz.slot, Object.fromEntries(finished.map((r) => [r.uid, r.points]))), t("quiz.inSheet", { n: quiz.slot }))}>{t("quiz.toSheet")}</Button>}
      </div>
      {max && <p className="tiny muted">{t("quiz.sheetNote")}</p>}
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th scope="col">{t("auth.name")}</th><th scope="col">{t("quiz.rightCount")}</th>{max && <th scope="col">{t("quiz.points")} <span className="num" dir="ltr">/{max}</span></th>}{opens && <th scope="col">{opens.title}</th>}<th scope="col">{t("admin.status")}</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.uid}>
                <th scope="row" dir="auto">{r.name}</th>
                <td className="num" dir="ltr">{r.done ? `${r.right} / ${answers.length}` : "–"}</td>
                {max && <td className="num">{r.points ?? "–"}</td>}
                {opens && <td>{r.open ? <Pill tone="ok">{t("quiz.isOpen")}</Pill> : <Button size="sm" variant="ghost" disabled={busy} onClick={() => window.confirm(t("quiz.letInAsk", { name: r.name, title: opens.title })) && run(() => savePass(quiz, r.uid), t("admin.done"))}><LockOpen aria-hidden="true" />{t("quiz.letIn")}</Button>}</td>}
                <td className="small">{!r.a ? <span className="muted">{t("quiz.notTaken")}</span> : r.a.submittedAt ? fmtDate(r.a.submittedAt) : r.done ? t("quiz.timeUp") : <Pill tone="info">{t("quiz.now")}</Pill>}</td>
                <td>{r.a && <Button size="sm" variant="ghost" disabled={busy} onClick={() => window.confirm(t("quiz.againAsk", { name: r.name })) && run(() => deleteDoc(doc(db, "quizAttempts", r.a.id)), t("admin.done"))}><RotateCcw aria-hidden="true" />{t("quiz.again")}</Button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function QuizzesTab({ courseId, course }) {
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const quizzes = useLive(query(collection(db, "quizzes"), where("courseId", "==", courseId)), `t-quizzes-${courseId}`);
  const tries = useLive(query(collection(db, "quizAttempts"), where("courseId", "==", courseId)), `t-tries-${courseId}`);
  const sessions = useLive(query(collection(db, "sessions"), where("courseId", "==", courseId), orderBy("order")), `sessions-${courseId}`).data || [];
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(null);
  const scoring = scoringOf(course);
  const list = [...(quizzes.data || [])].sort((a, b) => (a.slot || 99) - (b.slot || 99) || a.title.localeCompare(b.title));
  const used = new Set(list.map((q) => q.slot));
  const free = Array.from({ length: scoring.quizCount }, (_, i) => i + 1).find((n) => !used.has(n)) || 0;
  const startedOf = (id) => (tries.data || []).filter((a) => a.quizId === id).length;

  const edit = async (q) => {
    try {
      const [questions, key] = await Promise.all([getDoc(doc(db, "quizQuestions", q.id)), getDoc(doc(db, "quizKeys", q.id))]);
      setEditing({ ...q, items: (questions.data()?.items || []).map((x, i) => ({ ...x, answer: key.data()?.answers[i] >= 0 ? key.data().answers[i] : null })) });
    } catch (err) {
      toast(errorMessage(err, t));
    }
  };
  const remove = async (q) => {
    if (!window.confirm(`${t("teach.delete")}: ${q.title}?`)) return;
    try {
      await moveToTrash({ kind: "quiz", title: q.title, courseId, paths: ["quizzes", "quizQuestions", "quizKeys"].map((n) => `${n}/${q.id}`), unlock: sessions.filter((s) => s.needsQuiz === q.id).map((s) => s.id), news: [newsId("quiz", q.id)] });
      toast(t("bin.moved"));
    } catch (err) {
      toast(errorMessage(err, t));
    }
  };

  if (quizzes.loading) return <Skeleton h={160} />;
  if (editing) return <QuizForm courseId={courseId} sessions={sessions} scoring={scoring} initial={editing === "new" ? null : editing} taken={free} started={editing.id ? startedOf(editing.id) : 0} onClose={() => setEditing(null)} />;
  return (
    <div className="stack">
      <div><Button onClick={() => setEditing("new")}><Plus aria-hidden="true" />{t("quiz.new")}</Button></div>
      {list.length === 0 ? <Empty icon={ListChecks}>{t("quiz.none")}</Empty> : (
        <div className="panel flush">
          {list.map((q) => (
            <div key={q.id}>
              <div className="task-row">
                <div>
                  <strong>{q.title}</strong>
                  <div className="row tiny muted">
                    <span>{q.slot ? t("quiz.placeN", { n: q.slot, p: scoring.quizPoints }) : t("quiz.practice")}</span>
                    <span className="num">{t("quiz.count", { n: q.count })}</span>
                    {q.durationMin && <span className="num">{t("common.minutes", { n: q.durationMin })}</span>}
                    {q.dueAt && <span>{t("quiz.until", { date: fmtDate(q.dueAt) })}</span>}
                    {sessions.filter((s) => s.needsQuiz === q.id).map((s) => <Pill key={s.id} tone="info" icon={false}>{t("quiz.passFor", { n: q.pass, title: s.title })}</Pill>)}
                    {!q.published && <Pill tone="warn" icon={false}>{t("quiz.draft")}</Pill>}
                  </div>
                </div>
                <div className="row" style={{ gap: 4 }}>
                  <Button size="sm" variant="secondary" aria-expanded={open === q.id} onClick={() => setOpen(open === q.id ? null : q.id)}>{t("quiz.results")} <span className="num">{startedOf(q.id)}</span></Button>
                  <button type="button" className="icon-btn" aria-label={`${t("teach.edit")}: ${q.title}`} onClick={() => edit(q)}><Pencil aria-hidden="true" /></button>
                  <button type="button" className="icon-btn" aria-label={`${t("teach.delete")}: ${q.title}`} onClick={() => remove(q)}><Trash2 aria-hidden="true" /></button>
                </div>
              </div>
              {open === q.id && <Results courseId={courseId} quiz={q} scoring={scoring} opens={sessions.find((s) => s.needsQuiz === q.id)} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
