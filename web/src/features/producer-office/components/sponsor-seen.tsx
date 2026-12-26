"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { countSponsors } from "../actions/sponsor-count";

const PART_IN_VIEW = 0.3;

/** Counts the sponsors inside as seen, once, when they scroll into view. */
export function SeenSponsors({ ids, children }: { ids: string[]; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const key = ids.join(",");
  useEffect(() => {
    if (!ref.current || !key || typeof IntersectionObserver === "undefined") return;
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      seen.disconnect();
      void countSponsors(key.split(","), "seen");
    }, { threshold: PART_IN_VIEW });
    seen.observe(ref.current);
    return () => seen.disconnect();
  }, [key]);
  return <div ref={ref}>{children}</div>;
}
