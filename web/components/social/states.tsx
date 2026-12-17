import Link from "next/link";
import { Icon, Skeleton } from "@/components/ui";

// Couldn't load: plain words and a Try again link (works from server pages, no script needed).
export function LoadFailed({ what, href }: { what: string; href: string }) {
  return (
    <div role="alert" className="grid gap-2 rounded-[16px] border border-error-line bg-error-soft p-4 md:p-5">
      <p className="flex items-center gap-2 font-semibold"><Icon name="alert" className="text-error" />We couldn&rsquo;t load {what}.</p>
      <p>It may be a weak signal or a problem on our side. Nothing you wrote was lost.</p>
      <Link href={href} className="inline-flex min-h-12 items-center gap-2 justify-self-start font-semibold"><Icon name="retry" size={18} />Try again</Link>
    </div>
  );
}

export function FeedSkeleton({ label, count = 3 }: { label: string; count?: number }) {
  return (
    <div role="status" aria-live="polite" className="mx-auto grid max-w-[680px] gap-4">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-12" />
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="grid gap-3 rounded-[16px] border border-line p-4">
          <div className="flex items-center gap-3"><Skeleton className="h-11 w-11 rounded-full" /><Skeleton className="h-5 w-40" /></div>
          <Skeleton className="h-4" /><Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-48" />
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ label, rows = 6 }: { label: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="mx-auto grid max-w-[760px] gap-3">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-12" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 py-2"><Skeleton className="h-11 w-11 rounded-full" /><div className="grid flex-1 gap-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-4 w-2/3" /></div></div>
      ))}
    </div>
  );
}
