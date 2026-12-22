import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { auth } from "../firebase/config";
import "../styles/SecureVideoPlayer.css";

// من ملف .env
const VIDEO_BASE = import.meta.env.VITE_VIDEO_BASE_URL; // https://videos.yourdomain.com
const KEY_ENDPOINT = import.meta.env.VITE_KEY_ENDPOINT; // نفس الرابط اللي حطيته في encode.sh

function getDeviceId() {
  try {
    let id = localStorage.getItem("egy_device_id");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("egy_device_id", id);
    }
    return id;
  } catch {
    return "storage-blocked-device";
  }
}

/**
 * الاستخدام:
 *   <SecureVideoPlayer videoId="arduino-s1" watermark="ahmed@mail.com • 7fK2aQ" />
 */
export default function SecureVideoPlayer({ videoId, watermark }) {
  const wrapRef = useRef(null);
  const videoRef = useRef(null);
  const wmRef = useRef(null);
  const tokenRef = useRef(null);

  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [pos, setPos] = useState({ top: 12, left: 8 });

  // 1) تشغيل الفيديو
  useEffect(() => {
    let hls;
    let refreshTimer;
    let cancelled = false;

    async function start() {
      const user = auth.currentUser;
      if (!user) {
        setError("سجّل دخول الأول.");
        return;
      }

      tokenRef.current = await user.getIdToken();
      if (cancelled) return;

      // التوكن بيخلص بعد ساعة، فبنجدّده
      refreshTimer = setInterval(async () => {
        tokenRef.current = await user.getIdToken(true);
      }, 45 * 60 * 1000);

      if (!Hls.isSupported()) {
        setError("المتصفح ده مش بيدعم تشغيل الفيديو. جرّب Chrome أو Safari حديث.");
        return;
      }

      hls = new Hls({
        // بنضيف بيانات الدخول على طلب المفتاح بس، مش على قطع الفيديو
        xhrSetup: (xhr, url) => {
          if (url.startsWith(KEY_ENDPOINT)) {
            xhr.setRequestHeader("Authorization", `Bearer ${tokenRef.current}`);
            xhr.setRequestHeader("X-Device-Id", getDeviceId());
          }
        },
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        const status = data.response?.code;
        if (status === 403) {
          setError("حسابك مش مشترك في الكورس ده، أو وصلت للحد الأقصى من الأجهزة.");
        } else if (status === 401) {
          setError("سجّل دخول تاني.");
        } else {
          setError("حصلت مشكلة في تشغيل الفيديو. جرّب تحدّث الصفحة.");
        }
      });

      hls.loadSource(`${VIDEO_BASE}/${videoId}/master.m3u8`);
      hls.attachMedia(videoRef.current);
    }

    start();
    return () => {
      cancelled = true;
      clearInterval(refreshTimer);
      if (hls) hls.destroy();
    };
  }, [videoId]);

  // 2) العلامة المائية بتغيّر مكانها
  useEffect(() => {
    const t = setInterval(() => {
      setPos({ top: 8 + Math.random() * 76, left: 4 + Math.random() * 56 });
    }, 7000);
    return () => clearInterval(t);
  }, []);

  // 3) لو حد شال العلامة المائية أو خبّاها، الفيديو بيوقف
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const check = () => {
      const el = wmRef.current;
      let ok = !!el && wrap.contains(el);
      if (ok) {
        const cs = getComputedStyle(el);
        ok =
          cs.display !== "none" &&
          cs.visibility === "visible" &&
          parseFloat(cs.opacity) >= 0.1;
      }
      if (!ok) {
        if (videoRef.current) videoRef.current.pause();
        setBlocked(true);
      }
    };

    const timer = setInterval(check, 1500);
    const observer = new MutationObserver(check);
    observer.observe(wrap, { subtree: true, childList: true, attributes: true });
    return () => {
      clearInterval(timer);
      observer.disconnect();
    };
  }, []);

  // ملء الشاشة للحاوية كلها (مش الفيديو بس) عشان العلامة المائية تفضل ظاهرة
  const goFullscreen = () => {
    const w = wrapRef.current;
    if (!w) return;
    if (w.requestFullscreen) w.requestFullscreen();
    else if (w.webkitRequestFullscreen) w.webkitRequestFullscreen();
  };

  return (
    <div
      className="sv-wrap"
      ref={wrapRef}
      onContextMenu={(e) => e.preventDefault()}
    >
      <video
        ref={videoRef}
        className="sv-video"
        controls
        playsInline
        disablePictureInPicture
        controlsList="nodownload nofullscreen noremoteplayback"
      />

      <div
        ref={wmRef}
        className="sv-watermark"
        style={{ top: `${pos.top}%`, left: `${pos.left}%` }}
      >
        {watermark}
      </div>

      <button type="button" className="sv-fs" onClick={goFullscreen}>
        ملء الشاشة
      </button>

      {error && <div className="sv-msg">{error}</div>}
      {blocked && (
        <div className="sv-msg">
          الفيديو اتوقف لأن العلامة المائية اتشالت أو اتخفّت. حدّث الصفحة وجرّب تاني.
        </div>
      )}
    </div>
  );
}
