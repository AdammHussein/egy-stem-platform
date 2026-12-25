export const MAX_LINKS = 20;

/** What someone typed, as a full https address, or "" when it isn't one. "tinkercad.com" gets its https. */
export function httpsLink(raw) {
  const text = String(raw || "").trim();
  if (!text || /\s/.test(text)) return "";
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    return u.protocol === "https:" && u.hostname.includes(".") && u.href.length <= 500 ? u.href : "";
  } catch {
    return "";
  }
}

/** The database keeps any text, so only real https links are ever shown. */
export const safeLinks = (list) => (Array.isArray(list) ? list : []).filter((l) => l && typeof l.title === "string" && httpsLink(l.url) === l.url).slice(0, MAX_LINKS);
