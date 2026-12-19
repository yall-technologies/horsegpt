import { FeedSkeleton } from "@features/social-feed";
export default function Loading() {
  return <FeedSkeleton label="Loading the post…" count={1} />;
}
