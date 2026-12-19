import { ListSkeleton } from "@features/social-feed";
export default function Loading() {
  return <ListSkeleton label="Loading…" rows={3} />;
}
