import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/I18nProvider";
import { loadPdf } from "../lib/readQuizFile";

/** A PDF drawn on the page, for phones and the Android app, which can't show one inside a page themselves. */
export default function PdfPages({ url, title }) {
  const { t } = useI18n();
  const box = useRef(null);
  const [state, setState] = useState("loading");
  useEffect(() => {
    let gone = false;
    let task = null;
    const el = box.current;
    (async () => {
      task = await loadPdf(await (await fetch(url)).arrayBuffer());
      const pdf = await task.promise;
      const width = el.clientWidth;
      for (let n = 1; n <= pdf.numPages && !gone; n++) {
        const page = await pdf.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: (width / base.width) * Math.min(2, window.devicePixelRatio || 1) });
        const canvas = Object.assign(document.createElement("canvas"), { width: Math.floor(viewport.width), height: Math.floor(viewport.height) });
        canvas.setAttribute("aria-label", `${title} ${n}/${pdf.numPages}`);
        canvas.setAttribute("role", "img");
        await page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport }).promise;
        if (gone) return;
        el.append(canvas);
        setState("ready");
      }
    })().catch(() => !gone && setState("failed"));
    return () => {
      gone = true;
      task?.destroy();
      el.replaceChildren();
    };
  }, [url, title]);
  return (
    <>
      {state !== "ready" && <p className="small muted" role="status">{t(state === "loading" ? "common.loading" : "files.unreadable")}</p>}
      <div ref={box} className="pdf-pages" />
    </>
  );
}
