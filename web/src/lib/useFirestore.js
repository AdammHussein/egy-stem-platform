import { useEffect, useState } from "react";
import { onSnapshot } from "firebase/firestore";

/**
 * Live query/doc subscription. Pass null to skip. `key` must change whenever the query changes
 * (queries are objects, so we can't compare them directly).
 * Returns { data, loading, error }. For a query, data is an array of { id, ...fields }.
 */
export function useLive(refOrQuery, key) {
  const [state, setState] = useState({ data: undefined, loading: !!refOrQuery, error: null, key });

  useEffect(() => {
    if (!refOrQuery) {
      setState({ data: undefined, loading: false, error: null, key });
      return undefined;
    }
    setState((s) => ({ ...s, loading: true, key }));
    return onSnapshot(
      refOrQuery,
      (snap) => {
        const data = "docs" in snap
          ? snap.docs.map((d) => ({ id: d.id, ...d.data() }))
          : snap.exists()
            ? { id: snap.id, ...snap.data() }
            : null;
        setState({ data, loading: false, error: null, key });
      },
      (error) => setState({ data: undefined, loading: false, error, key })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state.key === key ? state : { data: undefined, loading: !!refOrQuery, error: null };
}
