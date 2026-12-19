import { FeedSkeleton } from "@features/social-feed";
export default function Loading() {
  return <FeedSkeleton label="Loading the group…" count={2} />;
}
