import { comeBackReads } from "../services/come-back-reads";
import { comeBackAction } from "../actions/come-back-action";
import { streakLabel } from "../domain/come-back";

// In a chat: the streak (days in a row two people wrote) and Restore while the window from Admin is open.
export async function StreakBar({ threadId }: { threadId: string }) {
  const s = (await comeBackReads({ streaks: [threadId] })).streaks.get(threadId);
  if (!s || (!s.alive && !s.restorable) || (s.alive && s.count < 2 && !s.restorable)) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[14.5px]">
      {s.alive && s.count >= 2 && <span className="font-semibold">{streakLabel(s.count)}</span>}
      {s.restorable && (
        <form action={comeBackAction}>
          <input type="hidden" name="tool" value="restore" /><input type="hidden" name="thread" value={threadId} />
          <button type="submit" className="btn btn-secondary min-h-11">Restore the streak</button>
        </form>
      )}
    </div>
  );
}
