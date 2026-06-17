import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * Client-side progressive rendering for already-fetched arrays.
 * Reduces initial DOM cost and improves mobile scroll perf without backend changes.
 *
 * Usage:
 *   const { visible, sentinelRef, hasMore } = useInfiniteList(items, { pageSize: 24 });
 *   {visible.map(...)} <div ref={sentinelRef} />
 */
export function useInfiniteList<T>(items: T[], opts?: { pageSize?: number; initialPages?: number }) {
  const pageSize = opts?.pageSize ?? 24;
  const initialPages = opts?.initialPages ?? 1;
  const [pages, setPages] = useState(initialPages);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Reset paging when the underlying list identity changes (e.g. new search/filter)
  // We compare length + first/last id to avoid resetting on harmless re-renders.
  const signature = useMemo(() => {
    if (!items || items.length === 0) return '0';
    const first: any = items[0];
    const last: any = items[items.length - 1];
    return `${items.length}:${first?.id ?? ''}:${last?.id ?? ''}`;
  }, [items]);

  useEffect(() => { setPages(initialPages); }, [signature, initialPages]);

  const total = items?.length ?? 0;
  const visibleCount = Math.min(pages * pageSize, total);
  const visible = useMemo(() => (items || []).slice(0, visibleCount), [items, visibleCount]);
  const hasMore = visibleCount < total;

  useEffect(() => {
    if (!hasMore) return;
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setPages((p) => p + 1);
      },
      { rootMargin: '400px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, visibleCount]);

  return { visible, sentinelRef, hasMore, total, visibleCount };
}
