import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize, Minimize, Pause, Play, RotateCcw, Volume1, Volume2, VolumeX } from "lucide-react";
import { youtubeEmbedUrl } from "../lib/live";
import { useRecorderGuard } from "../lib/desktop";
import "../styles/SecureVideoPlayer.css";

const YT_ORIGIN = "https://www.youtube-nocookie.com";
const PLAYING = 1;
const HIDE_AFTER_MS = 3000;
const MIDDLE_MS = 4000; // YouTube draws a grey button in the middle this long after a start
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function clock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, "0");
  return `${h ? `${h}:` : ""}${mm}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * YouTube video or live stream inside the platform, with the moving name watermark.
 *   onTick ({ position, duration, delta })  like SecureVideoPlayer, for watch progress
 *
 * YouTube's own fullscreen is off (fs=0): this container goes fullscreen, so the watermark stays.
 * Nothing of YouTube shows. Its controls are off, our cover stays on until the picture is moving and comes
 * back at the end, a layer over the iframe takes every click, and the iframe is three times as tall as the
 * picture with the extra cut off, because YouTube puts its title and logo at the iframe's own top and bottom.
 * (That cut assumes wide videos: a 4:3 or vertical one would lose its top and bottom.)
 *   live  no speed, and the bar covers the class so far (when YouTube allows going back), with a button back to live
 *   children  shown over the picture, also in full screen
 * Honest limit: a YouTube video can't be encrypted, and an enrolled student with
 * technical skills can still find its id. Use the encrypted player for the most valuable videos.
 */
export default function YouTubePlayer({ youtubeId, watermark, title, labels = {}, startAt = 0, live = false, onTick, onPause, children }) {
  const wrapRef = useRef(null);
  const frameRef = useRef(null);
  const cbRef = useRef({});
  const playing = useRef(false);
  const [start] = useState(startAt); // later progress updates must not reload the iframe
  const [pos, setPos] = useState({ top: 12, left: 8 });
  const [isFs, setIsFs] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(100);
  const [muted, setMuted] = useState(false);
  const [stage, setStage] = useState("idle"); // idle | starting | slow | on | ended
  const [quiet, setQuiet] = useState(false); // controls hidden while watching
  const [middle, setMiddle] = useState(true); // our own button over YouTube's
  const [time, setTime] = useState({ now: startAt, total: 0 });
  const [dvr, setDvr] = useState(null); // live: how far back YouTube lets us go, { start, end, head }
  const [speed, setSpeed] = useState(1);
  const timers = useRef([]);
  const hideTimer = useRef(null);
  const recorders = useRecorderGuard();
  const blocked = recorders.length > 0;

  useEffect(() => {
    cbRef.current = { onTick, onPause };
  });

  const send = useCallback(
    (msg) => frameRef.current?.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: "widget", ...msg }), YT_ORIGIN),
    []
  );
  const command = useCallback((func, args = []) => send({ event: "command", func, args }), [send]);
  const clearTimers = () => timers.current.forEach(clearTimeout);

  // Controls show on any movement and leave again while the video plays.
  const wake = useCallback(() => {
    setQuiet(false);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setQuiet(playing.current), HIDE_AFTER_MS);
  }, []);

  // YouTube IFrame API over postMessage (no third-party script on our page).
  useEffect(() => {
    if (blocked) return undefined;
    let heard = false;
    let last = null;
    let duration = 0;
    const onMessage = (e) => {
      if (e.origin !== YT_ORIGIN || e.source !== frameRef.current?.contentWindow) return;
      let d;
      try {
        d = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!heard) {
        heard = true;
        command("addEventListener", ["onError"]);
      }
      if (d.event === "onError") setFailed(true);
      const info = d.info;
      if (!info || typeof info !== "object") return;
      if (typeof info.duration === "number") duration = info.duration;
      const p = live && info.progressState;
      if (p) {
        const next = p.allowSeeking && p.seekableEnd - p.seekableStart > 30 ? { start: p.seekableStart, end: p.seekableEnd, head: p.isAtLiveHead === true } : null;
        setDvr((x) => (x && next && x.head === next.head && Math.floor(x.end) === Math.floor(next.end) && x.start === next.start ? x : next));
      }
      if (typeof info.playerState === "number") {
        const was = playing.current;
        playing.current = info.playerState === PLAYING;
        setIsPlaying(playing.current);
        if (playing.current && !was) {
          clearTimers();
          timers.current = [setTimeout(() => setStage("on"), 250), setTimeout(() => setMiddle(false), MIDDLE_MS)];
          wake();
        }
        if (info.playerState === 0) setStage("ended");
        if (!playing.current) {
          setMiddle(true);
          if (was) cbRef.current.onPause?.();
        }
      }
      if (typeof info.currentTime === "number") {
        const now = info.currentTime;
        const delta = playing.current && last !== null && now > last && now - last < 4 ? now - last : 0;
        last = now;
        // Stop just short of the end, before YouTube suggests other videos.
        if (!live && playing.current && duration > 5 && now > duration - 0.8) {
          command("pauseVideo");
          setStage("ended");
        }
        setTime((x) => (Math.floor(x.now) === Math.floor(now) && x.total === duration ? x : { now, total: duration }));
        cbRef.current.onTick?.({ position: now, duration, delta });
      }
    };
    window.addEventListener("message", onMessage);
    const hello = setInterval(() => (heard ? clearInterval(hello) : send({ event: "listening" })), 500);
    return () => {
      window.removeEventListener("message", onMessage);
      clearInterval(hello);
      clearTimers();
      clearTimeout(hideTimer.current);
      playing.current = false;
      setIsPlaying(false);
      setStage("idle");
    };
  }, [blocked, youtubeId, live, send, command, wake]);

  useEffect(() => {
    const move = () => setPos({ top: 8 + Math.random() * 70, left: 4 + Math.random() * 60 });
    const id = setInterval(move, 7000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onFs = () => setIsFs(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const togglePlay = () => {
    if (playing.current) {
      command("pauseVideo");
      return;
    }
    if (stage === "ended") command("seekTo", [0, true]);
    if (stage !== "on") setStage("starting");
    command("setVolume", [volume]);
    command("playVideo");
    clearTimers();
    if (stage === "on") return;
    timers.current = [
      // Some browsers start a video only without sound; the student turns it up from the volume bar.
      setTimeout(() => { command("mute"); setMuted(true); command("playVideo"); }, 5000),
      setTimeout(() => setStage("slow"), 12000),
    ];
  };

  // A finger's first tap only brings the controls back.
  const onShield = (e) => {
    const hidden = quiet && e.nativeEvent.pointerType === "touch";
    wake();
    if (!hidden) togglePlay();
  };

  const seek = (e) => {
    const now = Number(e.target.value);
    setTime((x) => ({ ...x, now }));
    if (dvr) setDvr({ ...dvr, head: now >= dvr.end - 5 });
    command("seekTo", [now, true]);
  };
  const goLive = () => {
    seek({ target: { value: dvr.end } });
    if (!playing.current) command("playVideo");
  };
  // What the bar covers: the whole video, or the live class so far.
  const from = live ? dvr?.start ?? 0 : 0;
  const to = live ? dvr?.end ?? 0 : time.total;
  const at = live && dvr?.head ? to : Math.min(Math.max(time.now, from), to);
  const canSeek = live ? Boolean(dvr) : true;

  const changeSpeed = (e) => {
    const v = Number(e.target.value);
    setSpeed(v);
    command("setPlaybackRate", [v]);
  };

  const changeVolume = (v) => {
    const next = Math.min(100, Math.max(0, v));
    setVolume(next);
    setMuted(next === 0);
    command("setVolume", [next]);
    command(next === 0 ? "mute" : "unMute");
  };
  const toggleMute = () => {
    if (muted && volume === 0) return changeVolume(50);
    command(muted ? "unMute" : "mute");
    setMuted(!muted);
  };

  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else if (wrapRef.current?.requestFullscreen) wrapRef.current.requestFullscreen();
    else setIsFs((x) => !x); // iPhones have no fullscreen for pages: fill the window instead
  };

  // Keyboard, as in any video player. Buttons, sliders and text boxes keep their own keys.
  const onKey = useRef(null);
  useEffect(() => {
    onKey.current = (e) => {
      if (blocked || e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.("input, select, textarea, button, a, [contenteditable]")) return;
      const jump = (by) => canSeek && to > 0 && seek({ target: { value: Math.min(to - 1, Math.max(from, at + by)) } });
      const act = { " ": togglePlay, k: togglePlay, m: toggleMute, f: toggleFs, ArrowLeft: () => jump(-5), ArrowRight: () => jump(5), ArrowUp: () => changeVolume(volume + 10), ArrowDown: () => changeVolume(volume - 10) }[e.key];
      if (!act) return;
      e.preventDefault();
      wake();
      act();
    };
  });
  useEffect(() => {
    const on = (e) => onKey.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const VolumeIcon = muted ? VolumeX : volume < 50 ? Volume1 : Volume2;
  const message = blocked
    ? (labels.recorder || "Close the screen recording program to continue: {names}").replace("{names}", recorders.join(", "))
    : failed
      ? labels.youtubeError || "This video can't play right now."
      : "";

  return (
    <div ref={wrapRef} className="sv-wrap" data-fullscreen={isFs} data-quiet={quiet && isPlaying} onPointerMove={wake} onFocus={wake} onContextMenu={(e) => e.preventDefault()}>
      {!blocked && (
        <>
          <div className="sv-stage"><div className="sv-crop"><iframe
            ref={frameRef}
            className="sv-video"
            src={youtubeEmbedUrl(youtubeId, { start, origin: window.location.origin })}
            title={title}
            tabIndex={-1}
            allow="autoplay; encrypted-media"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            referrerPolicy="strict-origin-when-cross-origin"
            style={{ border: 0 }}
          /></div></div>
          <div className="sv-shield" onClick={onShield} />
          {stage === "on" && middle && <span className="sv-start sv-middle" data-playing={isPlaying} aria-hidden="true">{isPlaying ? <Pause /> : <Play />}</span>}
          {stage !== "on" && (
            <button type="button" className="sv-cover board" onClick={togglePlay} disabled={stage === "starting"} aria-label={labels.playPause || "Play or pause"}>
              <span className="sv-start">{stage === "starting" ? <i className="sv-wait" /> : stage === "ended" ? <RotateCcw aria-hidden="true" /> : <Play aria-hidden="true" />}</span>
              <strong dir="auto">{title}</strong>
              {stage === "slow" && <span>{live ? labels.slowLive : labels.slow}</span>}
            </button>
          )}
          <div className="sv-controls" dir="ltr">
            <button type="button" onClick={togglePlay} aria-label={labels.playPause || "Play or pause"}>
              {isPlaying ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            </button>
            {canSeek && (
              <input
                className="sv-seek" type="range" min={Math.floor(from)} max={Math.max(Math.floor(from) + 1, Math.floor(to))} value={Math.floor(at)} style={{ "--at": `${to > from ? ((at - from) / (to - from)) * 100 : 0}%` }}
                onChange={seek} aria-label={labels.seek || "Seek"} aria-valuetext={live ? `-${clock(to - at)}` : clock(at)}
              />
            )}
            {!live && <span className="num">{clock(time.now)} / {clock(time.total)}</span>}
            {live && dvr && !dvr.head && <span className="num">-{clock(to - at)}</span>}
            {live && dvr && <button type="button" className="sv-live" data-on={dvr.head} onClick={goLive} disabled={dvr.head}>{dvr.head ? labels.atLive || "Live" : labels.goLive || "Back to live"}</button>}
            <button type="button" onClick={toggleMute} aria-label={labels.mute || "Mute"} aria-pressed={muted}>
              <VolumeIcon aria-hidden="true" />
            </button>
            <input className="sv-volume" type="range" min="0" max="100" step="5" value={muted ? 0 : volume} style={{ "--at": `${muted ? 0 : volume}%` }} onChange={(e) => changeVolume(Number(e.target.value))} aria-label={labels.volume || "Volume"} />
            {!live && (
              <select value={speed} onChange={changeSpeed} aria-label={labels.speed || "Speed"}>
                {SPEEDS.map((v) => <option key={v} value={v}>{v}×</option>)}
              </select>
            )}
          </div>
        </>
      )}
      {children}
      {message && <div className="sv-msg" role="alert">{message}</div>}
      <div className="sv-watermark" style={{ top: `${pos.top}%`, left: `${pos.left}%` }} aria-hidden="true">
        {watermark}
      </div>
      <button type="button" className="sv-fs" onClick={toggleFs} aria-label={isFs ? labels.exitFullscreen : labels.fullscreen}>
        {isFs ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
      </button>
    </div>
  );
}
