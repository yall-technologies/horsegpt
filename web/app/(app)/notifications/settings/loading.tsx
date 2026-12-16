import { ListSkeleton } from "@/components/social/states";
export default function Loading() {
  return <ListSkeleton label="Loading your notification settings…" rows={8} />;
}
