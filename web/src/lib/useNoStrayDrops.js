import { useEffect } from "react";

/** A file dropped just outside a drop box would otherwise replace the page and lose the form. */
export function useNoStrayDrops() {
  useEffect(() => {
    const stop = (e) => e.preventDefault();
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);
}
