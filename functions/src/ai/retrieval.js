// Tiny keyword retriever (BM25-style) over course materials. Works for Arabic and English and needs
// no embeddings service, so it costs nothing. ~16 h of content per course fits easily in memory.

const AR_DIACRITICS = /[\u064B-\u065F\u0670\u0640]/g;
const STOP = new Set(
  (
    "the a an and or of to in on for is are was were be it this that with as at by from how what why when which who " +
    "do does did can i you my me we our your use used using about into than then there their its not no yes " +
    "في من على الى إلى عن ان أن إن هو هي هذا هذه ذلك تلك ما ماذا لماذا كيف متى هل او أو و ثم مع كان كانت يكون انا أنا انت أنت " +
    "احنا ايه إيه ازاي إزاي ليه عايز عاوز يعني بتاع اللي الي"
  ).split(/\s+/)
);

function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(AR_DIACRITICS, "")
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}\s]/gu, " ");
}

// Light stemming; only strips when at least 3 characters remain ("led" stays "led", "leds" -> "led").
function stem(t) {
  if (/^[a-z]+$/.test(t)) {
    const m = t.match(/^(.{3,}?)(ing|ed|es|s)$/);
    return m ? m[1] : t;
  }
  // Arabic: strip the definite article and common prefixes/suffixes.
  let s = t;
  const p = s.match(/^(وال|بال|كال|فال|لل|ال)(.{3,})$/);
  if (p) s = p[2];
  const q = s.match(/^(.{3,}?)(ات|ون|ين|ها|هم|ه)$/);
  if (q) s = q[1];
  return s;
}

function tokenize(text) {
  return normalize(text)
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem)
    .filter((t) => t.length > 1);
}

/** Splits materials into ~700-character chunks on paragraph boundaries. */
function chunkMaterials(materials, size = 700) {
  const chunks = [];
  for (const m of materials) {
    const paras = String(m.text || "").split(/\n\s*\n/);
    let buf = "";
    for (const p of paras) {
      if ((buf + "\n\n" + p).length > size && buf) {
        chunks.push({ materialId: m.id, title: m.title, text: buf.trim() });
        buf = p;
      } else {
        buf = buf ? `${buf}\n\n${p}` : p;
      }
    }
    if (buf.trim()) chunks.push({ materialId: m.id, title: m.title, text: buf.trim() });
  }
  return chunks;
}

/**
 * Returns the best chunks with a normalised relevance score 0..1
 * (share of distinct question terms the chunk covers, weighted by rarity).
 */
function retrieve(question, materials, { k = 4, minScore = 0.34 } = {}) {
  const chunks = chunkMaterials(materials).map((c) => ({ ...c, terms: tokenize(`${c.title} ${c.text}`) }));
  const qTerms = [...new Set(tokenize(question))];
  if (!qTerms.length || !chunks.length) return { hits: [], bestScore: 0 };

  const N = chunks.length;
  const df = new Map(qTerms.map((t) => [t, chunks.filter((c) => c.terms.includes(t)).length]));
  const idf = (t) => Math.log(1 + (N - df.get(t) + 0.5) / (df.get(t) + 0.5));
  const totalIdf = qTerms.reduce((s, t) => s + idf(t), 0) || 1;
  const avgLen = chunks.reduce((s, c) => s + c.terms.length, 0) / N;

  const scored = chunks.map((c) => {
    let bm25 = 0;
    let covered = 0;
    for (const t of qTerms) {
      const tf = c.terms.filter((x) => x === t).length;
      if (!tf) continue;
      covered += idf(t);
      bm25 += idf(t) * ((tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * (c.terms.length / avgLen))));
    }
    return { ...c, score: covered / totalIdf, bm25 };
  });
  scored.sort((a, b) => b.score - a.score || b.bm25 - a.bm25);
  const hits = scored.filter((c) => c.score >= minScore).slice(0, k).map(({ terms, ...rest }) => rest);
  return { hits, bestScore: scored[0] ? scored[0].score : 0 };
}

module.exports = { normalize, tokenize, chunkMaterials, retrieve };
