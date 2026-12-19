import { redirect } from "next/navigation";

// No list at /posts: posts live in the feed.
export function PostsScreen() {
  redirect("/feed");
}
