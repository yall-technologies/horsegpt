import { ListSkeleton } from "@/components/social/states";
export default function Loading() {
  return <ListSkeleton label="Loading the conversation…" rows={5} />;
}
