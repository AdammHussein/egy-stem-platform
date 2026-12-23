import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { loadCourseBook } from "../../lib/gradebook";
import { useToast } from "../../components/ui";

/** The course's attendance and scores, read when the tab opens. `change` updates one list after a save. */
export function useBook(courseId) {
  const { t } = useI18n();
  const toast = useToast();
  const [book, setBook] = useState(null);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      setBook(await loadCourseBook(courseId));
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);
  useEffect(() => void refresh(), [refresh]);
  const change = (list, fn) => setBook((b) => ({ ...b, [list]: fn(b[list]) }));
  return { book, busy, refresh, change };
}
