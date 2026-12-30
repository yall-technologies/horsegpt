"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** Seven tabs don't fit on a phone, so this slides the row until the picked one shows. It never moves the page itself. */
export function TabInSight({ current, children }: { current: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = box.current?.querySelector("nav");
    const on = row?.querySelector<HTMLElement>("[aria-current=page]");
    if (!row || !on) return;
    const [r, t] = [row.getBoundingClientRect(), on.getBoundingClientRect()];
    if (t.right > r.right || t.left < r.left) row.scrollLeft += t.left - r.left - (r.width - t.width) / 2;
  }, [current]);
  return <div ref={box} className="min-w-0">{children}</div>;
}
