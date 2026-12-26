/* eslint-disable react-refresh/only-export-components */
import { useState } from "react";
import { collection, query, where } from "firebase/firestore";
import { Award, Download } from "lucide-react";
import { db } from "../firebase/config";
import { useI18n } from "../i18n/I18nProvider";
import { canSave } from "../lib/saveFile";
import { useLive } from "../lib/useFirestore";
import { certificateGap } from "../../../shared/logic/certificates.js";
import { Button, useToast } from "./ui";

/** The certificates an admin has given this student. */
export function useCertificates(uid) {
  const mine = useLive(uid ? query(collection(db, "certificates"), where("uid", "==", uid), where("shared", "==", true)) : null, uid ? `certs-${uid}` : null);
  return (mine.data || []).filter((c) => !certificateGap(c));
}

function DownloadButton({ certificate, variant, label }) {
  const { t } = useI18n();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!canSave()) return <span className="small muted">{t("cert.inBrowser")}</span>;
  const get = async () => {
    setBusy(true);
    try {
      await (await import("../lib/certificateStore")).downloadCertificate(certificate);
    } catch {
      toast(t("err.generic"));
    } finally {
      setBusy(false);
    }
  };
  return <Button variant={variant} loading={busy} onClick={get}><Download aria-hidden="true" />{label}</Button>;
}

/** On the course page, once this course's certificate has been given. */
export function CourseCertificate({ uid, courseId }) {
  const { t } = useI18n();
  const certificate = useCertificates(uid).find((c) => c.courseId === courseId);
  if (!certificate) return null;
  return (
    <section className="course-cert" aria-label={t("cert.yours")}>
      <Award aria-hidden="true" />
      <div>
        <strong>{t("cert.congrats")}</strong>
        <p className="small">{t("cert.yours")}</p>
      </div>
      <DownloadButton certificate={certificate} variant="signal" label={t("cert.get")} />
    </section>
  );
}

/** All of the student's certificates, on the grades page. Shows nothing until there is one. */
export default function MyCertificates({ uid, courseName }) {
  const { t } = useI18n();
  const ready = useCertificates(uid);
  if (!ready.length) return null;
  return (
    <section className="panel stack my-certs" aria-labelledby="my-certs">
      <h2 id="my-certs">{t("cert.mine")}</h2>
      {ready.map((c) => (
        <div key={c.id} className="row-between">
          <strong>{courseName(c.courseId)}</strong>
          <DownloadButton certificate={c} label={t("cert.download")} />
        </div>
      ))}
    </section>
  );
}
