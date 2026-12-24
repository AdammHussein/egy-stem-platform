import { Bytes, doc, getDoc, writeBatch } from "firebase/firestore";
import { db } from "../firebase/config";
import { PART_BYTES } from "../../../shared/logic/certificates.js";
import { pictureJpeg } from "./certificateStore";

// Work handed in as pictures or PDFs is kept in the database, because file storage needs a paid plan.
// Pictures are shrunk first: the whole free database holds about 1 GB.
export const MAX_FILES = 3;
export const MAX_PDF = 3 * 1024 * 1024;
const PICTURE = { maxWidth: 1600, maxBytes: 400_000 };

export const isPdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
const part = (submissionId, slot, i) => doc(db, "submissionFiles", `${submissionId}_${slot}_${i}`);

/** "" when a chosen file can be used, or why not: "type" or "size". */
export function fileProblem(f) {
  if (!isPdf(f) && !/^image\/(png|jpeg|webp|gif|bmp|avif)$/.test(f.type)) return "type";
  return f.size > (isPdf(f) ? MAX_PDF : 25 * 1024 * 1024) ? "size" : "";
}

/**
 * Stores what the student attached. `items`: files already handed in ({ slot, name, ... }) and new ones ({ file }).
 * Returns the list to keep on the submission. Throws Error("unreadable") when one can't be opened.
 */
export async function saveSubmissionFiles({ uid, taskId, courseId }, items) {
  const id = `${taskId}_${uid}`;
  const free = [0, 1, 2].filter((s) => !items.some((x) => x.slot === s));
  const kept = [];
  for (const item of items) {
    if (!item.file) {
      const { slot, name, type, size, parts } = item;
      kept.push({ slot, name, type, size, parts });
      continue;
    }
    const pdf = isPdf(item.file);
    let bytes;
    try {
      bytes = pdf ? new Uint8Array(await item.file.arrayBuffer()) : (await pictureJpeg(item.file, PICTURE)).bytes;
    } catch {
      throw new Error("unreadable");
    }
    if (pdf && String.fromCharCode(...bytes.subarray(0, 5)) !== "%PDF-") throw new Error("unreadable");
    const slot = free.shift();
    const parts = Math.ceil(bytes.length / PART_BYTES);
    const batch = writeBatch(db);
    for (let i = 0; i < parts; i++) batch.set(part(id, slot, i), { uid, taskId, courseId, data: Bytes.fromUint8Array(bytes.slice(i * PART_BYTES, (i + 1) * PART_BYTES)) });
    await batch.commit();
    kept.push({ slot, name: item.file.name.slice(-120), type: pdf ? "pdf" : "image", size: bytes.length, parts });
  }
  return kept;
}

/** Clears the parts nothing points to any more, after the submission was saved. */
export async function dropOldFiles(submissionId, before, after) {
  const now = Object.fromEntries(after.map((f) => [f.slot, f.parts]));
  const batch = writeBatch(db);
  for (const f of before) for (let i = now[f.slot] || 0; i < f.parts; i++) batch.delete(part(submissionId, f.slot, i));
  await batch.commit();
}

/** A link to the file in this browser. Release it with URL.revokeObjectURL. */
export async function openSubmissionFile(submissionId, f) {
  const parts = await Promise.all(Array.from({ length: f.parts }, (_, i) => getDoc(part(submissionId, f.slot, i))));
  if (parts.some((p) => !p.exists())) throw Object.assign(new Error("missing"), { code: "not-found" });
  return URL.createObjectURL(new Blob(parts.map((p) => p.data().data.toUint8Array()), { type: f.type === "pdf" ? "application/pdf" : "image/jpeg" }));
}
