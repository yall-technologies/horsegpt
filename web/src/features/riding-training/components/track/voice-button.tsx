import { Button } from "@core/ui/button";

type Voice = { supported: boolean; listening: boolean; refused: boolean; start: () => void; stop: () => void };

/** Hands-free: start, pause, resume and finish by voice. Hidden where the browser can't listen. */
export function VoiceButton({ voice }: { voice: Voice }) {
  if (!voice.supported) return null;
  return (
    <div className="grid gap-1">
      <Button icon="mic" aria-pressed={voice.listening} onClick={voice.listening ? voice.stop : voice.start}>{voice.listening ? "Stop listening" : "Use my voice"}</Button>
      <p role="status" className="text-[15px] text-muted">
        {voice.refused ? "The microphone is blocked. Allow it in your browser settings, then try again." : voice.listening ? "Listening. Say start ride, pause, resume or finish ride." : ""}
      </p>
    </div>
  );
}
