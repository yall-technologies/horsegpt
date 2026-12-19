import { Skeleton } from "@core/ui";

const TABS = 6;

// State 2 for the horse hub (S04 to S08, S21, S23): photo, names and the tab row as shapes; names fill in as they come.
export function HorseLoading({ label = "Loading this horse…" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="grid gap-4">
      <span className="sr-only">{label}</span>
      <div className="flex items-center gap-4"><Skeleton className="h-24 w-24 rounded-[20px]" /><div className="grid flex-1 gap-2"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-5 w-1/2" /></div></div>
      <div className="flex flex-wrap gap-2">{Array.from({ length: TABS }).map((_, i) => <Skeleton key={i} className="h-11 w-20" />)}</div>
      <Skeleton className="h-40" />
      <Skeleton className="h-14" />
    </div>
  );
}
