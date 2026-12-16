import { ListSkeleton } from "@/components/social/states";
export default function Loading() {
  return <ListSkeleton label="Loading services…" rows={3} />;
}
