"use client";
import { useEffect, useRef, type ReactNode } from "react";

const MIDDLE = 2;

/** Around a row of tabs that can be wider than a phone: slides the row so the open tab is in sight. */
export function ShownTab({ current, children }: { current: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = box.current?.querySelector("nav");
    const on = row?.querySelector<HTMLElement>("[aria-current=page]");
    if (!row || !on) return;
    const at = on.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft;
    row.scrollLeft = at - (row.clientWidth - on.offsetWidth) / MIDDLE;
  }, [current]);
  return <div ref={box}>{children}</div>;
}
