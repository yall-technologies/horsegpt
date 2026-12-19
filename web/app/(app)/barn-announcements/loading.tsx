import { FeedSkeleton } from "@features/social-feed";
export default function Loading() {
  return <FeedSkeleton label="Loading barn announcements…" count={2} />;
}
