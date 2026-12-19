import { ListSkeleton } from "@features/social-feed";
export default function Loading() {
  return <ListSkeleton label="Loading sponsors…" rows={4} />;
}
