// Tiny Firestore REST client that acts as the signed-in user.

function toValue(v) {
  if (v === null) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  if (typeof v === "object") return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toValue(x)])) } };
  return { stringValue: String(v) };
}

function fromValue(v) {
  if ("integerValue" in v) return Number(v.integerValue);
  if ("mapValue" in v) return fieldsOf(v.mapValue);
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fromValue);
  if ("nullValue" in v) return null;
  return Object.values(v)[0]; // string, boolean, double, timestamp
}

export const fieldsOf = (doc) => Object.fromEntries(Object.entries(doc.fields || {}).map(([k, v]) => [k, fromValue(v)]));

export function firestore(env, token) {
  const name = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const base = `${env.FIRESTORE_URL || "https://firestore.googleapis.com"}/v1/${name}`;

  async function call(url, body) {
    const r = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    throw Object.assign(new Error(r.status === 401 ? "login" : r.status === 403 ? "forbidden" : "database"), {
      status: r.status === 401 || r.status === 403 ? r.status : 503,
    });
  }

  return {
    /** Fields of one document, or null when it doesn't exist. Throws 401/403 when the rules refuse. */
    async get(path) {
      const d = await call(`${base}/${path}`);
      return d && fieldsOf(d);
    },
    async listByCourse(collection, courseId) {
      const rows = await call(`${base}:runQuery`, {
        structuredQuery: {
          from: [{ collectionId: collection }],
          where: { fieldFilter: { field: { fieldPath: "courseId" }, op: "EQUAL", value: { stringValue: courseId } } },
          limit: 200,
        },
      });
      return (rows || []).filter((r) => r.document).map((r) => ({ id: r.document.name.split("/").pop(), ...fieldsOf(r.document) }));
    },
    /** Creates documents together, each with createdAt = server time. docs: [[collection, data], ...] */
    async create(docs) {
      await call(`${base}:commit`, {
        writes: docs.map(([collection, data]) => ({
          update: { name: `${name}/${collection}/${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`, fields: toValue(data).mapValue.fields },
          updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }],
          currentDocument: { exists: false },
        })),
      });
    },
  };
}
