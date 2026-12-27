import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";

const FEED = { href: "/feed", label: "Feed" };

/** The shell around every screen of the feed: a way back, a title, one narrow column. */
export function FeedFrame({ title, sub, back = FEED, children }: { title?: string; sub?: string; back?: { href: string; label: string }; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-[680px] grid-cols-[minmax(0,1fr)] gap-4">
      <Link href={back.href} className="inline-flex min-h-12 items-center gap-1 justify-self-start font-semibold"><Icon name="chevronLeft" size={18} />{back.label}</Link>
      {title && <PageHeader title={title} sub={sub} />}
      {children}
    </div>
  );
}
