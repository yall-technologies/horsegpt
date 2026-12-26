"use client";
import { useEffect, useRef } from "react";

/** Around a long row of tabs: slides the row so the open tab is in sight on a phone. Moves only the row, never the page. */
export function ShowCurrentTab({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = box.current?.querySelector("nav");
    const tab = row?.querySelector<HTMLElement>("[aria-current=page]");
    if (row && tab) row.scrollLeft += tab.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - tab.offsetWidth) / 2;
  }, []);
  return <div ref={box} className="min-w-0">{children}</div>;
}
