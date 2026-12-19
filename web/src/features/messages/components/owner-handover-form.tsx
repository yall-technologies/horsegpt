import { chatAdminAction } from "../actions/chat-admin-action";
import type { ChatMember } from "../services/chat-members";

// Shown to the chat owner beside each other person: open it, then confirm. The owner stays on as an admin.
export function OwnerHandoverForm({ threadId, m }: { threadId: string; m: ChatMember }) {
  return (
    <details className="text-[14.5px]">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">Make owner</summary>
      <form action={chatAdminAction} className="mt-2 grid gap-2">
        <input type="hidden" name="thread" value={threadId} /><input type="hidden" name="tool" value="owner" />
        <input type="hidden" name="link" value={m.link} />
        <p className="text-muted">{m.name} becomes the owner of this chat. You stay on as an admin.</p>
        <button type="submit" className="btn btn-secondary min-h-11 justify-self-start">Hand over to {m.name}</button>
      </form>
    </details>
  );
}
