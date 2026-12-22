// Pictures chosen from the computer are shrunk in the browser and stored inside the database document,
// so uploads need no paid storage. firestore.rules enforce the same size limit.
export const MAX_IMAGE_CHARS = 200_000; // about 150 KB
const MAX_WIDTH = 960;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** "" when the file can be used, otherwise the reason: "type" or "size". */
export function imageProblem(file) {
  if (!/^image\/(png|jpeg|webp|gif|bmp|avif)$/.test(file?.type || "")) return "type";
  return file.size > MAX_FILE_BYTES ? "size" : "";
}

/** Image file -> small data: URL. Throws when the browser can't read the picture. */
export async function shrinkImage(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  for (let width = Math.min(MAX_WIDTH, bitmap.width); width >= 200; width = Math.round(width * 0.75)) {
    canvas.width = width;
    canvas.height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.65]) {
      let url = canvas.toDataURL("image/webp", quality);
      if (!url.startsWith("data:image/webp")) {
        // Safari can't write WebP. JPEG has no transparency, so put white behind the picture.
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        url = canvas.toDataURL("image/jpeg", quality);
      }
      if (url.length <= MAX_IMAGE_CHARS) return url;
    }
  }
  throw new Error("image too large");
}
