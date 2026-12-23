import { useState } from "react";
import { collection, query, where } from "firebase/firestore";
import { Download } from "lucide-react";
import { db } from "../firebase/config";
import { useI18n } from "../i18n/I18nProvider";
import { device } from "../lib/desktop";
import { useLive } from "../lib/useFirestore";
import { certificateGap } from "../../../shared/logic/certificates.js";
import { Button, useToast } from "./ui";

/** The student's finished certificates, each to download as a PDF. Shows nothing until there is one. */
export default function MyCertificates({ uid, courseName }) {
  const { t } = useI18n();
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const mine = useLive(query(collection(db, "certificates"), where("uid", "==", uid)), `certs-${uid}`);
  const ready = (mine.data || []).filter((c) => !certificateGap(c));
  if (!ready.length) return null;
  const get = async (c) => {
    setBusy(c.id);
    try {
      await (await import("../lib/certificateStore")).downloadCertificate(c);
    } catch {
      toast(t("err.generic"));
    } finally {
      setBusy("");
    }
  };
  return (
    <section className="panel stack my-certs" aria-labelledby="my-certs">
      <h2 id="my-certs">{t("cert.mine")}</h2>
      {ready.map((c) => (
        <div key={c.id} className="row-between">
          <strong>{courseName(c.courseId)}</strong>
          {/* The Android app can't save files */}
          {device === "app" ? <span className="small muted">{t("cert.inBrowser")}</span> : <Button loading={busy === c.id} onClick={() => get(c)}><Download aria-hidden="true" />{t("cert.download")}</Button>}
        </div>
      ))}
    </section>
  );
}
