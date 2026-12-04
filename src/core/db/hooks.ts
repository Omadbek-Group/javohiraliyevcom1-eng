import { useEffect, useRef, useState, type DependencyList } from 'react';

interface Subscribable {
  subscribe(listener: () => void): () => void;
}

export interface LiveQuery<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | null;
  /** Manually re-run the query. */
  reload: () => void;
}

/**
 * Runs an async query and re-runs it whenever any of `sources` (repositories) change or `deps` change.
 * `const { data, loading, error } = useLiveQuery(() => projectsRepo.findAll(), [projectsRepo])`
 * Show <SkeletonList/> while `loading && !data`.
 */
export function useLiveQuery<T>(query: () => Promise<T>, sources: readonly Subscribable[], deps: DependencyList = []): LiveQuery<T> {
  const [state, setState] = useState<{ data: T | undefined; loading: boolean; error: Error | null }>({ data: undefined, loading: true, error: null });
  const [tick, setTick] = useState(0);
  const queryRef = useRef(query);
  queryRef.current = query;

  useEffect(() => {
    const unsubs = sources.map((s) => s.subscribe(() => setTick((t) => t + 1)));
    return () => unsubs.forEach((u) => u());
  }, sources);

  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    queryRef
      .current()
      .then((data) => alive && setState({ data, loading: false, error: null }))
      .catch((e: unknown) => alive && setState((s) => ({ data: s.data, loading: false, error: e instanceof Error ? e : new Error(String(e)) })));
    return () => {
      alive = false;
    };
  }, [tick, ...deps]);

  return { ...state, reload: () => setTick((t) => t + 1) };
}
