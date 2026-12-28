import { ListSkeleton } from "@/components/social/states";
export default function Loading() {
  return <ListSkeleton label="Loading riding lists…" rows={4} />;
}
