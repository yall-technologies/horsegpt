import { chatAdminAction } from "../actions/chat-admin-action";
import type { ChatMember } from "../services/chat-members";

// One person's tag (Vet, Farrier) and nickname in this chat. Shown for me, and for everyone when I'm a chat admin.
// In a 1:1 chat I can also name the other person (nickname only).
export function MemberTagForm({ threadId, m, nicknameOnly = false }: { threadId: string; m: ChatMember; nicknameOnly?: boolean }) {
  return (
    <form action={chatAdminAction} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <input type="hidden" name="thread" value={threadId} /><input type="hidden" name="tool" value="label" />
      {!m.me && <input type="hidden" name="link" value={m.link} />}
      {!nicknameOnly && <label className="grid gap-1 text-[14px] font-semibold">Tag
        <input name="label" defaultValue={m.label ?? ""} maxLength={40} placeholder="Vet, Farrier, Owner" className="input min-h-11 font-normal" />
      </label>}
      <label className="grid gap-1 text-[14px] font-semibold">Nickname here
        <input name="nickname" defaultValue={m.nickname ?? ""} maxLength={40} placeholder="Doc" className="input min-h-11 font-normal" />
      </label>
      <button type="submit" className="btn btn-secondary min-h-11">Save</button>
    </form>
  );
}
