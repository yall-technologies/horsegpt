"use client";
import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

// A tab that shows it was tapped while the next section loads (horse tabs take a few seconds on a phone,
// and with no sign of it Kinnon read the Health tab as "won't open", Dec 16).
function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span aria-hidden="true" className="ml-1.5 inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null;
}
export function TabLink({ children, ...props }: ComponentProps<typeof Link>) {
  return <Link {...props}>{children}<Pending /></Link>;
}
