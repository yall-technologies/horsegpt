import "server-only";
import { getPost, type FeedPost } from "../feed/social-data";

// Full posts for a short list of ids, in the same order, leaving out any the member can no longer see.
export async function postsByIds(ids: string[]): Promise<FeedPost[]> {
  const got = await Promise.all(ids.map((id) => getPost(id)));
  return got.map((r) => r.rows[0]).filter((p): p is FeedPost => !!p);
}
