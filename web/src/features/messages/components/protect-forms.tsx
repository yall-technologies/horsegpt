import { protectState } from "../services/protect-state";
import { switchOn } from "../services/switch-on";
import { protectAction } from "../actions/protect-action";
import { timerLabel } from "../domain/timer-label";

// In Chat info: the disappearing timer (Off or a choice from the admin panel) and, in a 1:1 chat, Start a sealed chat.
// Neither shows in a chat with a member under 18: a linked parent sees every message.
export async function ProtectForms({ threadId, otherId }: { threadId: string; otherId?: string }) {
  const [p, sealedOn] = await Promise.all([protectState(threadId), switchOn("messages_sealed_chats_on")]);
  if (!p || p.hasMinor) return null;
  return (
    <div className="grid gap-2">
      {p.canSetTimer && (
        <form action={protectAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="tool" value="timer" /><input type="hidden" name="thread" value={threadId} />
          <label className="grid gap-1 font-semibold">Disappearing messages
            <select name="hours" defaultValue={p.disappearHours ?? ""} className="input min-h-11 w-auto font-normal">
              <option value="">Off</option>
              {p.choices.map((h) => <option key={h} value={h}>{timerLabel(h)}</option>)}
            </select>
          </label>
          <button type="submit" className="btn btn-secondary min-h-11">Set timer</button>
        </form>
      )}
      {sealedOn && otherId && !p.sealed && (
        <form action={protectAction}>
          <input type="hidden" name="tool" value="sealed_open" /><input type="hidden" name="user" value={otherId} />
          <input type="hidden" name="thread" value={threadId} />
          <button type="submit" className="btn btn-secondary min-h-11">Start a sealed chat</button>
        </form>
      )}
    </div>
  );
}
