/**
 * True if the player's watermark is present, unedited and visible.
 * Checks removal, text edits, display/visibility/opacity, tiny font, clip/mask/filter tricks,
 * near-zero scale, transparent colour, z-index below the video, and being moved out of the frame.
 */
export function watermarkIntact(wrap, el, expectedText) {
  if (!wrap || !el || !el.isConnected || !wrap.contains(el)) return false;
  if (el.textContent !== expectedText) return false;
  const cs = getComputedStyle(el);
  if (cs.display === "none" || cs.visibility !== "visible" || parseFloat(cs.opacity) < 0.15) return false;
  if (parseFloat(cs.fontSize) < 9) return false;
  if ((cs.clipPath && cs.clipPath !== "none") || (cs.mask && cs.mask !== "none" && cs.mask !== "")) return false;
  if (cs.filter && cs.filter !== "none") return false;
  if (cs.transform && cs.transform !== "none") {
    const m = cs.transform.match(/matrix\(([^)]+)\)/);
    if (m) {
      const [a, b] = m[1].split(",").map(Number);
      if (Math.hypot(a, b) < 0.5) return false;
    }
  }
  const color = cs.color.match(/rgba?\(([^)]+)\)/);
  if (color) {
    const parts = color[1].split(",").map((s) => parseFloat(s));
    if (parts.length === 4 && parts[3] < 0.3) return false;
  }
  const z = parseInt(cs.zIndex, 10);
  if (!Number.isNaN(z) && z < 2) return false;
  // Layout box (skipped when there is no layout engine, e.g. jsdom in unit tests).
  const r = el.getBoundingClientRect();
  const w = wrap.getBoundingClientRect();
  if (w.width > 0 && w.height > 0) {
    if (r.width < 20 || r.height < 8) return false;
    const overlaps = r.right > w.left && r.left < w.right && r.bottom > w.top && r.top < w.bottom;
    if (!overlaps) return false;
  }
  return true;
}
