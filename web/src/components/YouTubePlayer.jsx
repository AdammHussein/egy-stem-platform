import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize, Minimize, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { youtubeEmbedUrl } from "../lib/live";
import { useRecorderGuard } from "../lib/desktop";
import "../styles/SecureVideoPlayer.css";

const YT_ORIGIN = "https://www.youtube-nocookie.com";
const PLAYING = 1;
const BUFFERING = 3;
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
 * YouTube's own controls are off and a transparent layer covers the whole iframe, so its title,
 * "Copy link", "Watch on YouTube" and right-click menu can't be reached; the controls here are ours.
 * If a browser (some phones) refuses to start from our button, the layer opens until playback starts.
 *   live  hides the seek bar and speed
 * Honest limit: a YouTube video can't be encrypted, and an enrolled student with
 * technical skills can still find its id. Use the encrypted player for the most valuable videos.
 */
export default function YouTubePlayer({ youtubeId, watermark, title, labels = {}, startAt = 0, live = false, onTick, onPause }) {
  const wrapRef = useRef(null);
  const frameRef = useRef(null);
  const cbRef = useRef({});
  const playing = useRef(false);
  const [start] = useState(startAt); // later progress updates must not reload the iframe
  const [pos, setPos] = useState({ top: 12, left: 8 });
  const [isFs, setIsFs] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState({ now: startAt, total: 0 });
  const [speed, setSpeed] = useState(1);
  const [needsTap, setNeedsTap] = useState(false);
  const tapTimer = useRef(null);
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
      if (typeof info.playerState === "number") {
        const was = playing.current;
        playing.current = info.playerState === PLAYING;
        setIsPlaying(playing.current);
        if (playing.current || info.playerState === BUFFERING) {
          clearTimeout(tapTimer.current);
          setNeedsTap(false);
        }
        if (was && !playing.current) cbRef.current.onPause?.();
      }
      if (typeof info.currentTime === "number") {
        const now = info.currentTime;
        const delta = playing.current && last !== null && now > last && now - last < 4 ? now - last : 0;
        last = now;
        setTime((x) => (Math.floor(x.now) === Math.floor(now) && x.total === duration ? x : { now, total: duration }));
        cbRef.current.onTick?.({ position: now, duration, delta });
      }
    };
    window.addEventListener("message", onMessage);
    const hello = setInterval(() => (heard ? clearInterval(hello) : send({ event: "listening" })), 500);
    return () => {
      window.removeEventListener("message", onMessage);
      clearInterval(hello);
      clearTimeout(tapTimer.current);
      playing.current = false;
      setIsPlaying(false);
    };
  }, [blocked, youtubeId, send, command]);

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
    command("playVideo");
    clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => setNeedsTap(true), 4000);
  };

  const seek = (e) => {
    const now = Number(e.target.value);
    setTime((x) => ({ ...x, now }));
    command("seekTo", [now, true]);
  };

  const changeSpeed = (e) => {
    const v = Number(e.target.value);
    setSpeed(v);
    command("setPlaybackRate", [v]);
  };

  const toggleMute = () => {
    command(muted ? "unMute" : "mute");
    setMuted(!muted);
  };

  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else if (wrapRef.current?.requestFullscreen) wrapRef.current.requestFullscreen();
    else setIsFs((x) => !x); // iPhones have no fullscreen for pages: fill the window instead
  };

  const message = blocked
    ? (labels.recorder || "Close the screen recording program to continue: {names}").replace("{names}", recorders.join(", "))
    : failed
      ? labels.youtubeError || "YouTube can't play this video here."
      : "";

  return (
    <div ref={wrapRef} className="sv-wrap" data-fullscreen={isFs} onContextMenu={(e) => e.preventDefault()}>
      {!blocked && (
        <>
          <iframe
            ref={frameRef}
            className="sv-video"
            src={youtubeEmbedUrl(youtubeId, { start, origin: window.location.origin })}
            title={title}
            tabIndex={-1}
            allow="autoplay; encrypted-media"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            referrerPolicy="strict-origin-when-cross-origin"
            style={{ border: 0 }}
          />
          {!needsTap && <div className="sv-shield" onClick={togglePlay} />}
          <div className="sv-controls" dir="ltr">
            <button type="button" onClick={togglePlay} aria-label={labels.playPause || "Play or pause"}>
              {isPlaying ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            </button>
            <button type="button" onClick={toggleMute} aria-label={labels.mute || "Mute"} aria-pressed={muted}>
              {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
            </button>
            {!live && (
              <>
                <input type="range" min="0" max={Math.max(1, Math.floor(time.total))} value={Math.floor(time.now)} onChange={seek} aria-label={labels.seek || "Seek"} />
                <span className="num">{clock(time.now)} / {clock(time.total)}</span>
                <select value={speed} onChange={changeSpeed} aria-label={labels.speed || "Speed"}>
                  {SPEEDS.map((v) => <option key={v} value={v}>{v}×</option>)}
                </select>
              </>
            )}
          </div>
        </>
      )}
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
