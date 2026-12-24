import { useEffect, useState } from "react";

/** Data that is read the first time it is wanted. After a failure it is asked for again when it is wanted anew. */
export function useLoaded<T>(load: () => Promise<T>, wanted: boolean): { data: T | null; failed: boolean } {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!wanted || data) return;
    let current = true;
    load().then((next) => { if (current) setData(next); }, (problem) => {
      console.error(problem);
      if (current) setFailed(true);
    });
    return () => { current = false; };
  }, [load, wanted, data]);
  return { data, failed: failed && !data };
}
