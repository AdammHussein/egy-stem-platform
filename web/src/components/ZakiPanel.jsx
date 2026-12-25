import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useI18n } from "../i18n/I18nProvider";
import { SCENES, WARDROBE } from "../lib/zakiLife";
import { saveBuddy } from "../firebase/api";
import { setBuddy, setLook, setPink, useBuddy } from "../lib/buddy";
import { useAuth } from "../auth/AuthProvider";
import BuddyPicker from "./BuddyPicker";
import { Button, Tabs } from "./ui";
import Zaki from "./Zaki";
import { HAIRS, readLook, tintsOf } from "./ZakiHair";

const TRICKS = ["talk", "joke", "dance", "pushups", "feed", "game", "nap"];
const SCENE_TRICKS = { snow: ["build"], rain: ["puddle"], beach: ["build", "kick", "tan"] };

function Choice({ label, options, value, onChange }) {
  return (
    <div className="zp-choice" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} type="button" className="chip" aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>
      ))}
    </div>
  );
}

/** Farida's hairstyle or hijab, then the colours it comes in. */
function HairPicker() {
  const { t } = useI18n();
  const { hair, tint } = readLook(useBuddy().look);
  const tints = tintsOf(hair);
  // The colour stays when the new style has it, so trying hairstyles doesn't reset it.
  const look = (id) => `${id}-${Object.hasOwn(tintsOf(id), tint) ? tint : Object.keys(tintsOf(id))[0]}`;
  return (
    <>
      <h3>{t("zaki.hair")}</h3>
      <div className="zp-outfits zp-hair">
        {Object.keys(HAIRS).map((id) => (
          <button key={id} type="button" aria-pressed={hair === id} onClick={() => setLook(look(id))}>
            <Zaki head who="farida" look={look(id)} />
            <span>{t(`zaki.hair.${id}`)}</span>
          </button>
        ))}
      </div>
      <h3 id="zp-tint">{t(HAIRS[hair].own ? "zaki.tint.scarf" : "zaki.tint.hair")}</h3>
      <div className="zp-tints" role="group" aria-labelledby="zp-tint">
        {Object.entries(tints).map(([id, c]) => (
          <button key={id} type="button" aria-pressed={tint === id} aria-label={t(`zaki.tint.${id}`)} title={t(`zaki.tint.${id}`)} onClick={() => setLook(`${hair}-${id}`)}><i style={{ background: c.base }} /></button>
        ))}
      </div>
    </>
  );
}

/** One group of clothes at a time, starting at the one being worn. */
function Clothes({ life, state, buddy }) {
  const { t } = useI18n();
  const chosen = state.prefs.outfit;
  const groups = Object.keys(WARDROBE[buddy]);
  const [group, setGroup] = useState(() => groups.find((g) => WARDROBE[buddy][g].includes(chosen)) || "daily");
  return (
    <>
      <h3>{t("zaki.clothes")}</h3>
      <Choice label={t("zaki.clothes")} value={group} onChange={setGroup} options={groups.map((g) => [g, t(`zaki.group.${g}`)])} />
      <div className="zp-outfits">
        {[...(group === "daily" ? ["auto"] : []), ...WARDROBE[buddy][group]].map((id) => (
          <button key={id} type="button" aria-pressed={chosen === id} onClick={() => life.dress(id)}>
            <Zaki outfit={id === "auto" ? state.outfit : id} />
            <span>{id === "auto" ? t("zaki.auto") : t(`zaki.fit.${id}`)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function Note({ life, prefs }) {
  const { t } = useI18n();
  const [text, setText] = useState(prefs.todo);
  const submit = (e) => {
    e.preventDefault();
    if (text.trim()) life.note(text.trim());
  };
  return (
    <form className="stack" style={{ gap: 6 }} onSubmit={submit}>
      <label className="small" htmlFor="zaki-note"><strong>{t("zaki.note")}</strong></label>
      <div className="zp-note">
        <input id="zaki-note" className="input" value={text} maxLength={60} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" variant="secondary">{t("zaki.noteSet")}</Button>
      </div>
    </form>
  );
}

export default function ZakiPanel({ life, state, onClose }) {
  const { t } = useI18n();
  const [tab, setTab] = useState("do");
  const ref = useRef(null);
  const { prefs, scene, act } = state;
  const { user } = useAuth();
  const { buddy, pink } = useBuddy();
  useEffect(() => ref.current?.focus(), []);
  const run = (name) => {
    onClose();
    if (name === "talk") life.chatter();
    else life.act(name);
  };

  return (
    <div className="zp" role="dialog" aria-label={t("zaki.options")} tabIndex={-1} ref={ref} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="zp-head">
        <Zaki head outfit={state.outfit} mood="happy" />
        <strong>{t("zaki.name")}</strong>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t("zaki.close")}><X aria-hidden="true" /></button>
      </div>
      <Tabs label={t("zaki.options")} value={tab} onChange={setTab} tabs={["do", "style", "weather", "settings"].map((id) => ({ id, label: t(`zaki.tab.${id}`) }))} />
      <div className="zp-body">
        {tab === "do" && (
          <>
            <div className="zp-tricks">
              {act === "focus" ? (
                <Button className="wide" onClick={() => { life.stopFocus(); onClose(); }}>{t("zaki.do.stopFocus")}</Button>
              ) : (
                <>
                  <Button className="wide" onClick={() => run("focus")}>{t("zaki.do.focus")}</Button>
                  {TRICKS.map((id) => <Button key={id} variant="secondary" size="sm" onClick={() => run(id)}>{t(`zaki.do.${id}`)}</Button>)}
                </>
              )}
            </div>
            <Note life={life} prefs={prefs} />
          </>
        )}
        {tab === "style" && buddy === "farida" && <HairPicker />}
        {tab === "style" && <Clothes key={buddy} life={life} state={state} buddy={buddy} />}
        {tab === "weather" && (
          <>
            <Choice label={t("zaki.tab.weather")} value={prefs.scene} onChange={(v) => life.save({ scene: v })} options={[["auto", t("zaki.auto")], ...SCENES.map((s) => [s, t(`zaki.scene.${s}`)])]} />
            {SCENE_TRICKS[scene] && act !== "focus" && (
              <div className="zp-tricks">
                {SCENE_TRICKS[scene].map((id) => <Button key={id} variant="secondary" size="sm" onClick={() => run(id)}>{t(`zaki.do.${scene}.${id}`)}</Button>)}
              </div>
            )}
          </>
        )}
        {tab === "settings" && (
          <>
            <BuddyPicker value={buddy} onChange={(v) => { setBuddy(v); saveBuddy(user.uid, v); }} />
            {buddy === "farida" && (
              <label className="check small">
                <input type="checkbox" checked={pink} onChange={(e) => setPink(e.target.checked)} />
                <span>{t("buddy.pink")}</span>
              </label>
            )}
            <strong className="small">{t("zaki.chat")}</strong>
            <Choice label={t("zaki.chat")} value={prefs.chat} onChange={(chat) => { life.save({ chat }); life.planChat(); }} options={["quiet", "normal", "chatty"].map((c) => [c, t(`zaki.chat.${c}`)])} />
            {["sound", "follow", "breaks", "show"].map((k) => (
              <label key={k} className="check small">
                <input type="checkbox" checked={prefs[k]} onChange={(e) => { life.save({ [k]: e.target.checked }); if (k === "show") onClose(); }} />
                <span>{t(`zaki.set.${k}`)}</span>
              </label>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
