import { useCallback, useEffect, useState } from "react";

/** Loads once on mount: the data, a failed flag, and retry(). A stale response never lands. */
export function useLoad<T>(fetcher: () => Promise<T>): { data: T | null; failed: boolean; retry: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    fetcher()
      .then((out) => {
        if (!current) return;
        setData(out);
        setFailed(false);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
    // fetcher is a module-level function; the effect reruns only on retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);

  return { data, failed, retry };
}
