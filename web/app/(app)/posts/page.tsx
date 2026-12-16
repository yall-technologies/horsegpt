import { redirect } from "next/navigation";

// No list at /posts: posts live in the feed.
export default function Page() {
  redirect("/feed");
}
