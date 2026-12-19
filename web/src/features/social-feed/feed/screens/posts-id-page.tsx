import { redirect } from "next/navigation";

// Older links (admin reports queue, email notifications) point at /posts/<id>; the post page lives in the feed.
export async function PostsIdScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/feed/${encodeURIComponent(id)}`);
}
