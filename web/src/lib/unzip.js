/** Reads chosen files out of a zip (a .docx is one). wanted: names. Returns { name: text }. Throws when it isn't a zip. */
export async function unzip(buffer, wanted) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip");
  const out = {};
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0 && view.getUint32(at, true) === 0x02014b50; i--) {
    const [method, packed, nameLen, extraLen, noteLen, local] = [view.getUint16(at + 10, true), view.getUint32(at + 20, true), view.getUint16(at + 28, true), view.getUint16(at + 30, true), view.getUint16(at + 32, true), view.getUint32(at + 42, true)];
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
    if (wanted.includes(name)) {
      const from = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.slice(from, from + packed);
      const stream = method === 8 ? new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))) : new Response(data);
      out[name] = await stream.text();
    }
    at += 46 + nameLen + extraLen + noteLen;
  }
  return out;
}
