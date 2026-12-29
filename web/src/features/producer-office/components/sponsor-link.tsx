"use client";
import type { ReactNode } from "react";
import { countSponsors } from "../actions/sponsor-count";

/** A sponsor's website. Opening it is counted, never slowed down. */
export function SponsorLink({ id, href, className, children }: { id: string; href: string; className?: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer sponsored" className={className} onClick={() => void countSponsors([id], "opened")}>
      {children}<span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
