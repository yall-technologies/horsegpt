import { Button } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { buttonClass } from "@core/ui/button";
import { BlockButton } from "@features/trust-safety";
import { answerRequest } from "../../actions/answer-request";

/** A first message from someone this member doesn't know. They aren't told it was read until it is accepted. */
export function RequestBar({ chat, name, other }: { chat: string; name: string; other: string | null }) {
  return (
    <div className="grid gap-2">
      <p className="text-[15px]"><strong>{name}</strong> wants to message you. They won&rsquo;t know you read this unless you accept.</p>
      <div className="flex flex-wrap items-center gap-2">
        <form action={answerRequest} className="flex flex-wrap gap-2">
          <input type="hidden" name="chat" value={chat} />
          <Button type="submit" variant="primary" name="answer" value="accept">Accept</Button>
          <ConfirmButton name="answer" value="decline" label="Decline" confirmLabel="Tap again to decline" className={buttonClass("secondary")} />
        </form>
        {other ? <BlockButton userId={other} back="/messages?show=requests" label="Block" /> : null}
      </div>
    </div>
  );
}
