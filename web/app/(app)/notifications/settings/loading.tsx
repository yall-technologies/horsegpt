import { ListSkeleton } from "@features/social-feed";
export default function Loading() {
  return <ListSkeleton label="Loading your notification settings…" rows={8} />;
}
