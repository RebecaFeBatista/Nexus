"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TableView } from "@/lib/mesa";

export function useSync(
  id: number,
  initial: TableView,
  onView: (view: TableView, prev: TableView) => void,
): { live: boolean; refresh: () => void } {
  const rev = useRef(initial.rev);
  const prev = useRef(initial);
  const failures = useRef(0);
  const unchanged = useRef(0);
  const [live, setLive] = useState(true);

  const refresh = useCallback(async () => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    try {
      const res = await fetch(`/api/campaigns/${id}/sync?rev=${rev.current}`, { cache: "no-store" });
      if (!res.ok) throw new Error("sync");
      const data = await res.json() as { rev: number; online: number[]; view?: TableView };
      failures.current = 0;
      setLive(true);
      if (data.view) {
        unchanged.current = 0;
        const next = data.view;
        onView(next, prev.current);
        prev.current = next;
        rev.current = data.rev;
      } else if (data.rev !== rev.current) {
        unchanged.current = 0;
        rev.current = data.rev;
      } else {
        unchanged.current++;
      }
      if (prev.current.rev !== data.rev && data.view) prev.current = { ...prev.current, rev: data.rev };
    } catch {
      failures.current++;
      if (failures.current >= 2) setLive(false);
    }
  }, [id, onView]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(async () => {
        await refresh();
        schedule();
      }, unchanged.current >= 90 ? 4000 : 2000);
    };
    const visible = () => {
      clearTimeout(timer);
      if (document.visibilityState === "hidden") return;
      unchanged.current = 0;
      void refresh();
      schedule();
    };
    schedule();
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refresh]);

  return { live, refresh };
}
