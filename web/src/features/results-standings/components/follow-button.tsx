import { ActionForm } from "@/components/community/action-form";
import { follow } from "../actions/follow";
import { unfollow } from "../actions/unfollow";
import { myFollows } from "../data/members";
import type { Side } from "../domain/compare-side";

/** Follow the results of a horse or rider. */
export async function FollowButton({ side, name }: { side: Side; name: string }) {
  const mine = await myFollows();
  if (!mine) return null;
  const on = mine.some((f) => f.kind === side.kind && f.src === side.src && f.ref === side.ref);
  return <ActionForm key={String(on)} action={on ? unfollow : follow} hidden={{ ...side, name }} submit={on ? "Stop following" : "Follow results"} variant="secondary" buttonClassName="min-h-12! px-4! text-[15px]!" />;
}
