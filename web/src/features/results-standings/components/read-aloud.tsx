"use client";
import { useSpeech } from "@/components/learn/speech";
import { Button } from "@core/ui/button";

/** Reads words out loud with the phone's own voice. Hidden where a browser has none. */
export function ReadAloud({ words }: { words: string }) {
  const s = useSpeech();
  if (!s.supported) return null;
  return <Button type="button" variant="secondary" onClick={() => (s.state === "idle" ? s.speak(words) : s.stop())}>{s.state === "idle" ? "Read it to me" : "Stop reading"}</Button>;
}
