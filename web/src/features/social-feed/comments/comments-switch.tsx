import Link from "next/link";
import { commentToolAction } from "./comment-actions";

// The poster's switch for comments on one post, plus a link to their hidden words.
export function CommentsSwitch({ postId, off }: { postId: string; off: boolean }) {
  return (
    <form action={commentToolAction} className="flex flex-wrap items-center gap-2 text-[15px]">
      <input type="hidden" name="post" value={postId} />
      <input type="hidden" name="do" value={off ? "comments_on" : "comments_off"} />
      <button type="submit" className="inline-flex min-h-12 items-center rounded-[12px] border border-line px-3 font-semibold hover:bg-side">
        {off ? "Turn comments on" : "Turn comments off"}
      </button>
      <Link href="/settings/comment-words" className="inline-flex min-h-12 items-center px-2 font-semibold">Hidden words</Link>
    </form>
  );
}
