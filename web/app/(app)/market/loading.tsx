import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="mx-auto grid max-w-[1180px] gap-4">
      <span className="sr-only">Loading ads…</span>
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-5 w-2/3 max-w-md" />
      <div className="flex gap-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11 w-28" />)}</div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => <div key={i} className="grid gap-2"><Skeleton className="aspect-[4/3]" /><Skeleton className="h-5 w-3/4" /><Skeleton className="h-5 w-1/3" /></div>)}
      </div>
    </div>
  );
}
