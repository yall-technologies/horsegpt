import { FeedSkeleton } from "@features/social-feed";
export default function Loading() {
  return <FeedSkeleton label="Loading this member…" count={2} />;
}
