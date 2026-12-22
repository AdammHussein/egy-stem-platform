import { useCallback, useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { Maximize, Minimize } from "lucide-react";
import { getDeviceId } from "../lib/data";
import { desktop, useRecorderGuard } from "../lib/desktop";
import { watermarkIntact } from "../lib/watermark";
import "../styles/SecureVideoPlayer.css";

/**
 * Protected HLS player (AES-128 segments from R2, key from the getKey Cloud Function).
 *
 * This is DETERRENCE + TRACEABILITY, not DRM. A website cannot block screenshots,
 * screen recorders or a phone camera. See docs/security-and-limits.md.
 *
 * Props:
 *   src         master.m3u8 URL
 *   getToken    async () => Firebase ID token (sent only to the key endpoint)
 *   watermark   "Student Name · ab12cd"
 *   startAt     resume position (seconds)
 *   onTick      ({ position, duration, delta }) on timeupdate; delta = seconds actually played since last tick
 *   onPause / onEnded
 *   labels      translated strings (see Watch page)
 *   keyEndpoint optional; key requests are sent here instead of the URL baked into the playlist
 *               (lets one encode work against production, staging and the emulator)
 */
const KEY_URL_RE = /\/getKey(\?|$)/;

export default function SecureVideoPlayer({ src, getToken, watermark, startAt = 0, onTick, onPause, onEnded, labels = {}, keyEndpoint = "" }) {
  const wrapRef = useRef(null);
  const videoRef = useRef(null);
  const wmRef = useRef(null);
  const tokenRef = useRef(null);
  const hlsRef = useRef(null);
  const lastTimeRef = useRef(null);
  const cbRef = useRef({ onTick, onPause, onEnded });
  cbRef.current = { onTick, onPause, onEnded };

  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [isFs, setIsFs] = useState(false);
  const [pos, setPos] = useState({ top: 12, left: 8 });
  const wmText = watermark || "EGY STEM";

  const block = useCallback(() => {
    const v = videoRef.current;
    if (v) v.pause();
    if (hlsRef.current) hlsRef.current.stopLoad();
    setBlocked(true);
  }, []);

  // 1) Load the stream.
  useEffect(() => {
    let hls;
    let refresh;
    let cancelled = false;
    const video = videoRef.current;

    async function start() {
      try {
        tokenRef.current = await getToken();
      } catch {
        setError(labels.loginRequired || "Please log in again.");
        return;
      }
      if (cancelled) return;
      refresh = setInterval(async () => {
        try {
          tokenRef.current = await getToken(true);
        } catch {
          /* next key request will 401 */
        }
      }, 45 * 60 * 1000);

      if (!Hls.isSupported()) {
        // Safari without MSE cannot attach our Authorization header to key requests.
        setError(labels.unsupported || "This browser can't play protected video.");
        return;
      }

      hls = new Hls({
        capLevelToPlayerSize: true,
        startLevel: -1,
        maxBufferLength: 30,
        xhrSetup: (xhr, url) => {
          if (KEY_URL_RE.test(url)) {
            if (keyEndpoint) xhr.open("GET", keyEndpoint + (url.includes("?") ? url.slice(url.indexOf("?")) : ""), true);
            xhr.setRequestHeader("Authorization", `Bearer ${tokenRef.current}`);
            xhr.setRequestHeader("X-Device-Id", getDeviceId());
            if (desktop) xhr.setRequestHeader("X-Device-Kind", "desktop");
          }
        },
      });
      hlsRef.current = hls;

      // Fatal network errors get a few retries with growing pauses, then an error message.
      // (Retrying at once and forever re-downloaded the first segment in a tight loop.)
      let retries = 0;
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (!data.fatal) return;
        const status = data.response?.code;
        if (status === 401) setError(labels.loginRequired || "Please log in again.");
        else if (status === 403) setError(labels.forbidden || "Not enrolled or device limit reached.");
        else if (status === 429) setError(labels.rate || "Too many requests.");
        else if (data.type === Hls.ErrorTypes.NETWORK_ERROR && retries < 4) {
          retries += 1;
          setTimeout(() => !cancelled && hls.startLoad(), 1000 * 2 ** retries);
        } else setError(labels.error || "The video couldn't load.");
      });
      // Reset only once a segment actually decrypted and played (a failing key still loads segments).
      hls.on(Hls.Events.FRAG_BUFFERED, () => {
        retries = 0;
      });
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (startAt > 5 && video) video.currentTime = startAt;
      });

      hls.loadSource(src);
      hls.attachMedia(video);
    }

    start();
    return () => {
      cancelled = true;
      clearInterval(refresh);
      if (hls) hls.destroy();
      hlsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  // 1b) Desktop Player: pause while a screen recorder is running.
  const recorders = useRecorderGuard();
  useEffect(() => {
    if (recorders.length) videoRef.current?.pause();
  }, [recorders]);

  // 2) Move the watermark.
  useEffect(() => {
    const t = setInterval(() => setPos({ top: 6 + Math.random() * 78, left: 4 + Math.random() * 58 }), 7000);
    return () => clearInterval(t);
  }, []);

  // 3) Pause if the watermark is removed, hidden, shrunk, covered or edited.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const known = new Set(Array.from(wrap.children));
    const check = () => {
      const foreign = Array.from(wrap.children).some((c) => !known.has(c) && !c.classList.contains("sv-msg"));
      if (foreign || !watermarkIntact(wrap, wmRef.current, wmText)) block();
    };
    const timer = setInterval(check, 1000);
    const observer = new MutationObserver(check);
    observer.observe(wrap, { subtree: true, childList: true, attributes: true, characterData: true });
    const styleObserver = new MutationObserver(check);
    styleObserver.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      clearInterval(timer);
      observer.disconnect();
      styleObserver.disconnect();
    };
  }, [wmText, block]);

  // 4) Full screen only on the wrapper (so the watermark stays), no PiP, no native fullscreen.
  useEffect(() => {
    const video = videoRef.current;
    const onFs = () => {
      const el = document.fullscreenElement || document.webkitFullscreenElement;
      setIsFs(el === wrapRef.current);
      if (el && el !== wrapRef.current) {
        video?.pause();
        (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
      }
    };
    const onPip = () => {
      document.exitPictureInPicture?.().catch(() => {});
      video?.pause();
    };
    const onIosFs = () => {
      video?.pause();
      video?.webkitExitFullscreen?.();
    };
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("webkitfullscreenchange", onFs);
    video?.addEventListener("enterpictureinpicture", onPip);
    video?.addEventListener("webkitbeginfullscreen", onIosFs);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("webkitfullscreenchange", onFs);
      video?.removeEventListener("enterpictureinpicture", onPip);
      video?.removeEventListener("webkitbeginfullscreen", onIosFs);
    };
  }, []);

  const toggleFullscreen = () => {
    const w = wrapRef.current;
    if (!w) return;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
    } else {
      (w.requestFullscreen || w.webkitRequestFullscreen)?.call(w);
    }
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v || blocked) return;
    const now = v.currentTime;
    const prev = lastTimeRef.current;
    lastTimeRef.current = now;
    // Count only real playback: small forward steps. Seeking doesn't count as watching.
    const delta = prev != null && now > prev && now - prev < 2 * (v.playbackRate || 1) ? now - prev : 0;
    cbRef.current.onTick?.({ position: now, duration: v.duration || 0, delta });
  };

  return (
    <div
      className="sv-wrap"
      ref={wrapRef}
      data-fullscreen={isFs}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      <video
        ref={videoRef}
        className="sv-video"
        controls={!blocked}
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        controlsList="nodownload nofullscreen noremoteplayback"
        onDoubleClick={(e) => {
          e.preventDefault();
          toggleFullscreen();
        }}
        onTimeUpdate={handleTimeUpdate}
        onSeeking={() => {
          lastTimeRef.current = null;
        }}
        onPause={() => cbRef.current.onPause?.()}
        onEnded={() => cbRef.current.onEnded?.()}
        onPlay={(e) => {
          if (blocked || recorders.length) e.currentTarget.pause();
        }}
        data-testid="sv-video"
      />

      <div
        ref={wmRef}
        className="sv-watermark"
        style={{ top: `${pos.top}%`, left: `${pos.left}%` }}
        aria-hidden="true"
        data-testid="sv-watermark"
      >
        {wmText}
      </div>

      <button
        type="button"
        className="sv-fs"
        onClick={toggleFullscreen}
        aria-label={isFs ? labels.exitFullscreen || "Exit full screen" : labels.fullscreen || "Full screen"}
      >
        {isFs ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
      </button>

      {error && !blocked && <div className="sv-msg" role="alert">{error}</div>}
      {recorders.length > 0 && !blocked && (
        <div className="sv-msg" role="alert" data-testid="sv-recorder">
          {(labels.recorder || "Close the screen recording program to continue: {names}").replace("{names}", recorders.join(", "))}
        </div>
      )}
      {blocked && (
        <div className="sv-msg" role="alert" data-testid="sv-blocked">
          {labels.tampered || "Playback stopped because the watermark was hidden or removed. Reload the page to continue."}
        </div>
      )}
    </div>
  );
}

