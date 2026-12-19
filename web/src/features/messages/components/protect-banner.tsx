import { Icon } from "@core/ui";
import { protectState } from "../services/protect-state";
import { timerLabel } from "../domain/timer-label";

// The line at the top of a chat that says it is sealed, or that its messages disappear, so nobody is surprised.
export async function ProtectBanner({ threadId, note }: { threadId: string; note?: string }) {
  const p = await protectState(threadId);
  const lines = [
    p?.sealed && "Sealed chat. Messages are locked on your two devices. HorseGPT can't read them, and AI is off.",
    p?.disappearHours && `Messages disappear ${timerLabel(p.disappearHours)} after they're sent. Saved messages stay.`,
  ].filter(Boolean);
  if (!lines.length && !note) return null;
  return (
    <div className="grid gap-2">
      {note && <p role="alert" className="error-box">{note}</p>}
      {lines.map((l) => (
        <p key={String(l)} role="status" className="flex gap-3 rounded-[14px] border border-line bg-soft px-4 py-3 text-[15px]">
          <Icon name="lock" className="mt-0.5 shrink-0 text-teal" /><span>{l}</span>
        </p>
      ))}
    </div>
  );
}
