import Link from "next/link";
import { EmptyState } from "@core/ui/empty-state";
import { PageHeader } from "@core/ui/page-header";

/** What a page of this app shows while Admin has its part switched off. */
export function SwitchedOff({ title, what }: { title: string; what: string }) {
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video" className="inline-flex min-h-11 items-center">Video and photo AI</Link></p>
      <PageHeader title={title} />
      <EmptyState icon="video" title={`${what} switched off right now`} body="Your own runs and videos are not touched by this." action={{ label: "My runs", href: "/video/library" }} />
    </>
  );
}
