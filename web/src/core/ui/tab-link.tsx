"use client";
import Link, { useLinkStatus } from "next/link";
import { useEffect, useRef, type ComponentProps } from "react";

// A tab that shows it was tapped while the next section loads (horse tabs take a few seconds on a phone,
// and with no sign of it Kinnon read the Health tab as "won't open", Dec 16).
function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span aria-hidden="true" className="ml-1.5 inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null;
}
export function TabLink({ children, ...props }: ComponentProps<typeof Link>) {
  const ref = useRef<HTMLAnchorElement>(null);
  const on = props["aria-current"] === "page";
  // On a phone the row of tabs is wider than the screen: bring the open one into sight, without moving the page.
  useEffect(() => {
    const row = on ? ref.current?.closest("nav") : null;
    if (!row || !ref.current || row.scrollWidth <= row.clientWidth) return;
    const tab = ref.current.getBoundingClientRect(), box = row.getBoundingClientRect();
    if (tab.left < box.left || tab.right > box.right) row.scrollLeft += tab.left - box.left - (box.width - tab.width) / 2;
  }, [on]);
  return <Link {...props} ref={ref}>{children}<Pending /></Link>;
}
