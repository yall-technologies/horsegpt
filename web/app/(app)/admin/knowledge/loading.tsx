import { Skeleton } from "@core/ui";

export default function KnowledgeLoading() {
  return <div role="status" aria-label="Loading knowledge sources" className="grid gap-3"><Skeleton className="h-8 w-64" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>;
}
