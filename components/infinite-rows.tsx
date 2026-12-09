"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { RowPage } from "@/lib/paging";

/**
 * A table body that shows the first page of rows (rendered on the server) and loads the next page
 * as the bottom of the table scrolls into view. `loadMore` is a server function that renders the
 * rows after `offset` with the same filters as the page.
 */
export function InfiniteRows({
  children,
  next: initialNext,
  loadMore,
  colSpan,
}: {
  children: ReactNode;
  next: number | null;
  loadMore: (offset: number) => Promise<RowPage>;
  colSpan: number;
}) {
  const [pages, setPages] = useState<ReactNode[]>([]);
  const [next, setNext] = useState(initialNext);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const loading = useRef(false);
  const sentinel = useRef<HTMLTableRowElement>(null);

  const load = useCallback(async () => {
    if (next == null || loading.current) return;
    loading.current = true;
    setStatus("loading");
    try {
      const page = await loadMore(next);
      setPages((prev) => [...prev, page.rows]);
      setNext(page.next);
      setStatus("idle");
    } catch {
      setStatus("error");
    } finally {
      loading.current = false;
    }
  }, [next, loadMore]);

  useEffect(() => {
    const row = sentinel.current;
    if (!row || next == null || status === "error") return;
    // Start loading a little before the end of the table comes into view.
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && load(), { rootMargin: "800px 0px" });
    observer.observe(row);
    return () => observer.disconnect();
  }, [load, next, status]);

  return (
    <tbody>
      {children}
      {pages.map((rows, i) => (
        // Each page is a fragment of keyed rows.
        <PageRows key={i}>{rows}</PageRows>
      ))}
      {next != null && (
        <tr ref={sentinel}>
          <td colSpan={colSpan} className="text-center text-sm text-stone-500">
            {status === "error" ? (
              <button type="button" className="link cursor-pointer" onClick={() => setStatus("idle")}>
                Couldn’t load more. Try again
              </button>
            ) : (
              // Hidden at first: the next page usually arrives before anyone could read this.
              <span className="appear-later">Loading…</span>
            )}
          </td>
        </tr>
      )}
    </tbody>
  );
}

function PageRows({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
