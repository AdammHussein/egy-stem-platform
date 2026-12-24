import { Bytes, collection, doc, getDoc, increment, query, serverTimestamp, where, writeBatch } from "firebase/firestore";
import { db } from "../firebase/config";
import { PART_BYTES } from "../../../shared/logic/certificates.js";
import { isPdf } from "./submissionFiles";

// PDFs that go with a lecture, kept in the database like the students' own files (submissionFiles.js).
export const MAX_HANDOUTS = 5;
const MAX_BYTES = 5 * 1024 * 1024; // firestore.rules use the same number
export const handoutsOf = (s) => query(collection(db, "handouts"), where("courseId", "==", s.courseId), where("sessionId", "==", s.id));
const part = (id, i) => doc(db, "handoutFiles", `${id}_${i}`);

/** Adds one PDF to a lecture. list: the ones already there. Throws Error("many" | "type" | "size" | "unreadable"). */
export async function addHandout(session, file, list) {
  const slot = [0, 1, 2, 3, 4].find((s) => !list.some((h) => h.id === `${session.id}_${s}`));
  if (slot === undefined) throw new Error("many");
  if (!isPdf(file)) throw new Error("type");
  if (file.size > MAX_BYTES) throw new Error("size");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.subarray(0, 5)) !== "%PDF-") throw new Error("unreadable");
  const id = `${session.id}_${slot}`;
  const at = { sessionId: session.id, courseId: session.courseId };
  const parts = Math.ceil(bytes.length / PART_BYTES);
  const batch = writeBatch(db);
  for (let i = 0; i < parts; i++) batch.set(part(id, i), { ...at, data: Bytes.fromUint8Array(bytes.slice(i * PART_BYTES, (i + 1) * PART_BYTES)) });
  batch.set(doc(db, "handouts", id), { ...at, name: file.name.slice(-120), size: bytes.length, parts, createdAt: serverTimestamp() });
  batch.update(doc(db, "sessions", session.id), { handouts: increment(1) });
  await batch.commit();
  return { id };
}

/** Removes handouts of one lecture. Pass keep = false when the lecture itself is being deleted. */
export async function removeHandouts(session, list, keep = true) {
  const batch = writeBatch(db);
  for (const h of list) {
    for (let i = 0; i < h.parts; i++) batch.delete(part(h.id, i));
    batch.delete(doc(db, "handouts", h.id));
  }
  if (keep) batch.update(doc(db, "sessions", session.id), { handouts: increment(-list.length) });
  await batch.commit();
}

/** A link to the file in this browser. Release it with URL.revokeObjectURL. */
export async function openHandout(h) {
  const parts = await Promise.all(Array.from({ length: h.parts }, (_, i) => getDoc(part(h.id, i))));
  if (parts.some((p) => !p.exists())) throw Object.assign(new Error("missing"), { code: "not-found" });
  return URL.createObjectURL(new Blob(parts.map((p) => p.data().data.toUint8Array()), { type: "application/pdf" }));
}
