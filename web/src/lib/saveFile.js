import { device } from "./desktop";

// Browsers save a file by themselves. Our Android app has to ask Android where to put it (MainActivity.Files).
const app = () => (typeof window === "undefined" ? null : window.EgyFiles);

/** False only in an Android app from before it could save files. */
export const canSave = () => device !== "app" || Boolean(app());

/** Saves what `url` holds (a link made in this browser) under `name`. */
export async function saveFile(url, name) {
  if (device !== "app") {
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    return;
  }
  const blob = await (await fetch(url)).blob();
  const data = await new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = fail;
    r.readAsDataURL(blob);
  });
  app().save(name, blob.type, data.slice(data.indexOf(",") + 1));
}
