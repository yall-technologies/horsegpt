import { Skeleton } from "@core/ui";

const FIELDS = 5;

// State 2 for form screens (S09 to S13, S17, S19): the title and field shapes, with the main button's place kept.
export function FormLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="grid gap-4">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-9 w-1/2 max-w-sm" />
      {Array.from({ length: FIELDS }).map((_, i) => <div key={i} className="grid gap-1"><Skeleton className="h-4 w-32" /><Skeleton className="h-12" /></div>)}
      <Skeleton className="h-12 w-40" />
    </div>
  );
}
