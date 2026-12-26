import { ActionForm } from "@/components/community/action-form";
import { follow } from "../actions/follow";
import { unfollow } from "../actions/unfollow";
import { myFollows } from "../data/members";
import type { FollowTarget } from "../domain/follow";

/** Follow a horse, rider, show, arena, producer, town, sire or standings board. */
export async function FollowButton({ side, name }: { side: FollowTarget; name: string }) {
  const mine = await myFollows();
  if (!mine) return null;
  const on = mine.some((f) => f.kind === side.kind && f.src === side.src && f.ref === side.ref);
  return <ActionForm key={String(on)} action={on ? unfollow : follow} hidden={{ ...side, name }} submit={on ? "Stop following" : "Follow"} variant="secondary" buttonClassName="min-h-12! px-4! text-[15px]!" />;
}
