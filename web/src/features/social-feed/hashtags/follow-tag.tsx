import { followTagAction } from "./hashtag-actions";

// Follow or unfollow button for a #tag or a hub (a plain form, works without script).
export function FollowTag({ id, kind, following, label }: { id: string; kind: "tag" | "hub"; following: boolean; label: string }) {
  return (
    <form action={followTagAction}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="on" value={following ? "0" : "1"} />
      <button type="submit" aria-pressed={following}
        className={`inline-flex min-h-12 items-center rounded-[12px] px-4 font-semibold ${following ? "border border-line" : "bg-teal text-white"}`}>
        {following ? `Following ${label}` : `Follow ${label}`}
      </button>
    </form>
  );
}
