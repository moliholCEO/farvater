import { useEffect, useState } from 'react';
import { allPages, api } from '../services/api';

export function useData(path, { all = false, revision = 0 } = {}) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    const load = all ? allPages : api;
    load(path, { signal: controller.signal }).then(
      data => {
        if (!controller.signal.aborted) setResult({ path, revision, data });
      },
      error => {
        if (!controller.signal.aborted) setResult({ path, revision, error: error.message });
      },
    );
    return () => controller.abort();
  }, [path, all, revision]);
  const current = result?.path === path && result?.revision === revision ? result : null;
  return { data: current?.data, previousData: path && !current ? result?.data : undefined,
    error: current?.error, loading: Boolean(path && !current) };
}
