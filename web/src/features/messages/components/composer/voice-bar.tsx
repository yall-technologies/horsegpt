import { Button } from "@core/ui";
import { secondsText } from "../../domain/chat-file";

export function VoiceBar({ seconds, max, onStop }: { seconds: number; max: number; onStop: (keep: boolean) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p role="status" className="flex min-w-36 flex-1 items-center gap-2 font-semibold tabular-nums"><span aria-hidden="true" className="h-3 w-3 animate-pulse rounded-full bg-error" />Recording {secondsText(seconds)}<span className="font-normal text-muted">of {secondsText(max)}</span></p>
      <Button variant="ghost" onClick={() => onStop(false)}>Cancel</Button>
      <Button variant="primary" icon="send" onClick={() => onStop(true)}>Send recording</Button>
    </div>
  );
}
