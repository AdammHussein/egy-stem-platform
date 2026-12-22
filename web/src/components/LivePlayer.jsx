import { useEffect, useRef, useState } from "react";
import { Maximize, Minimize } from "lucide-react";
import { youtubeEmbedUrl } from "../lib/live";
import { useRecorderGuard } from "../lib/desktop";
import "../styles/SecureVideoPlayer.css";

/**
 * YouTube live stream inside the platform, with the same moving name watermark as recorded videos.
 * YouTube's own fullscreen is off (fs=0); this container goes fullscreen instead, so the watermark
 * stays on screen. Honest limit: a YouTube stream can't be encrypted, and someone who digs the
 * video id out of the page can open it on YouTube. Recordings are re-published encrypted.
 */
export default function LivePlayer({ youtubeId, watermark, title, labels = {} }) {
  const wrapRef = useRef(null);
  const [pos, setPos] = useState({ top: 12, left: 8 });
  const [isFs, setIsFs] = useState(false);
  const recorders = useRecorderGuard();

  useEffect(() => {
    const move = () => setPos({ top: 8 + Math.random() * 78, left: 4 + Math.random() * 60 });
    const id = setInterval(move, 7000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onFs = () => setIsFs(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else wrapRef.current?.requestFullscreen?.();
  };

  return (
    <div ref={wrapRef} className="sv-wrap" data-fullscreen={isFs} onContextMenu={(e) => e.preventDefault()}>
      {recorders.length > 0 ? (
        <div className="sv-msg" role="alert">
          {(labels.recorder || "Close the screen recording program to continue: {names}").replace("{names}", recorders.join(", "))}
        </div>
      ) : (
        <iframe
          className="sv-video"
          src={youtubeEmbedUrl(youtubeId)}
          title={title}
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ border: 0 }}
        />
      )}
      <div className="sv-watermark" style={{ top: `${pos.top}%`, left: `${pos.left}%` }} aria-hidden="true">
        {watermark}
      </div>
      <button type="button" className="sv-fs" onClick={toggleFs} aria-label={isFs ? labels.exitFullscreen : labels.fullscreen}>
        {isFs ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
      </button>
    </div>
  );
}
