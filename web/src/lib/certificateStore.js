import { Bytes, collection, deleteField, doc, getDoc, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { MAX_PDF_BYTES, PART_BYTES } from "../../../shared/logic/certificates.js";
import { base64, jpegPdf } from "./certificate";
import { saveFile } from "./saveFile";

// The team's own certificates live in the database, readable only by their student and admins (firestore.rules).
// Never put them in the repository: it is public.

const stamp = () => ({ updatedAt: serverTimestamp(), updatedBy: auth.currentUser.uid });
const record = (uid, courseId) => doc(db, "certificates", `${courseId}_${uid}`);
const part = (uid, courseId, slot, i) => doc(db, "certificateFiles", `${courseId}_${uid}_${slot}${i}`);

/** A picture of any size -> a JPEG that fits one record. */
export async function pictureJpeg(file, { maxWidth = 2000, maxBytes = PART_BYTES } = {}) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  for (let w = Math.min(maxWidth, bitmap.width); w >= Math.min(600, bitmap.width); w = Math.round(w * 0.8)) {
    canvas.width = w;
    canvas.height = Math.round((bitmap.height * w) / bitmap.width);
    const c = canvas.getContext("2d");
    c.fillStyle = "#fff"; // JPEG has no transparency
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.9, 0.8, 0.65]) {
      const blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", quality));
      if (blob && blob.size <= maxBytes) return { bytes: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height };
    }
  }
  throw new Error("unreadable");
}

/** Stores one file for a student. Throws Error("type" | "size" | "unreadable") when it can't be used. `old` is their current record. */
export async function saveCertificateFile({ uid, courseId }, file, old) {
  const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (!pdf && !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("type");
  if (file.size > (pdf ? MAX_PDF_BYTES : 25 * 1024 * 1024)) throw new Error("size");
  const slot = pdf ? "pdf" : "jpeg";
  let made;
  try {
    made = pdf ? { bytes: new Uint8Array(await file.arrayBuffer()) } : await pictureJpeg(file);
  } catch {
    throw new Error("unreadable");
  }
  const { bytes, ...size } = made;
  if (pdf && String.fromCharCode(...bytes.subarray(0, 5)) !== "%PDF-") throw new Error("unreadable");
  const parts = Math.ceil(bytes.length / PART_BYTES);
  const batch = writeBatch(db);
  for (let i = 0; i < parts; i++) batch.set(part(uid, courseId, slot, i), { uid, courseId, data: Bytes.fromUint8Array(bytes.slice(i * PART_BYTES, (i + 1) * PART_BYTES)) });
  for (let i = parts; i < (old?.[slot]?.parts || 0); i++) batch.delete(part(uid, courseId, slot, i));
  batch.set(record(uid, courseId), { uid, courseId, [slot]: { name: file.name.slice(-200), size: bytes.length, parts, ...size }, ...stamp() }, { merge: true });
  await batch.commit();
}

/** Saves picture links, { uid: url }. An empty url takes the link away. */
export async function saveCertificateLinks(courseId, links) {
  const all = Object.entries(links);
  for (let i = 0; i < all.length; i += 10) {
    await Promise.all(all.slice(i, i + 10).map(([uid, url]) => setDoc(record(uid, courseId), { uid, courseId, imageUrl: url || deleteField(), ...stamp() }, { merge: true })));
  }
}

/** Gives finished certificates to their students, or takes the download away. A student hears about it once, when it first appears. */
export async function shareCertificates(list, shared, title = {}) {
  const change = list.filter((c) => Boolean(c.shared) !== shared);
  for (let i = 0; i < change.length; i += 200) {
    const batch = writeBatch(db);
    for (const c of change.slice(i, i + 200)) {
      batch.set(record(c.uid, c.courseId), { shared, ...stamp() }, { merge: true });
      if (shared) {
        batch.set(doc(collection(db, "notifications")), {
          uid: c.uid, type: "certificate", courseId: c.courseId, createdAt: serverTimestamp(), readAt: null,
          title: { en: `Your certificate is ready: ${title.en || c.courseId}`, ar: `شهادتك جاهزة: ${title.ar || title.en || c.courseId}` },
        });
      }
    }
    await batch.commit();
  }
  return change.length;
}

export async function removeCertificate(c) {
  const batch = writeBatch(db);
  for (const slot of ["pdf", "jpeg"]) for (let i = 0; i < (c[slot]?.parts || 0); i++) batch.delete(part(c.uid, c.courseId, slot, i));
  batch.delete(record(c.uid, c.courseId));
  await batch.commit();
}

async function read(c, slot) {
  const parts = await Promise.all(Array.from({ length: c[slot].parts }, (_, i) => getDoc(part(c.uid, c.courseId, slot, i))));
  const out = new Uint8Array(c[slot].size);
  let at = 0;
  for (const p of parts) {
    const bytes = p.data().data.toUint8Array();
    out.set(bytes, at);
    at += bytes.length;
  }
  return out;
}

/** The PDF to keep: the uploaded one, or one made from the uploaded picture. */
export const certificatePdf = async (c) => (c.pdf ? read(c, "pdf") : jpegPdf(await read(c, "jpeg"), c.jpeg.w, c.jpeg.h));

export const certificatePicture = async (c) => c.imageUrl || `data:image/jpeg;base64,${base64(await read(c, "jpeg"))}`;

/** As the mail script takes it. With a link the message shows the picture from there, so only the PDF is attached. */
export const certificateAttachment = async (c) => ({ pdf: base64(await certificatePdf(c)), ...(c.imageUrl ? {} : { jpeg: base64(await read(c, "jpeg")) }) });

export async function downloadCertificate(c) {
  const url = URL.createObjectURL(new Blob([await certificatePdf(c)], { type: "application/pdf" }));
  await saveFile(url, "EGY-STEM-Certificate.pdf");
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
