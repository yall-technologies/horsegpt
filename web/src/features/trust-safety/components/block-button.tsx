import { blockMember } from "../actions/block-member";
import { unblockMember } from "../actions/unblock-member";
import { ConfirmButton } from "@/components/confirm-button";
import { buttonClass } from "@/components/ui/button";

export function BlockButton({ userId, back, blocked, label = "Block this member" }: { userId: string; back: string; blocked?: boolean; label?: string }) {
  if (blocked) {
    return (
      <form action={unblockMember}>
        <input type="hidden" name="user_id" value={userId} /><input type="hidden" name="back" value={back} />
        <button className={buttonClass("secondary", "sm")}>Unblock</button>
      </form>
    );
  }
  return (
    <form action={blockMember}>
      <input type="hidden" name="user_id" value={userId} /><input type="hidden" name="back" value={back} />
      <ConfirmButton label={label} confirmLabel="Tap again to block. You won't see their posts, pages or horses, and you can't message each other." className={buttonClass("danger", "sm")} />
    </form>
  );
}
