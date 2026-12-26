"use client";
// Any part of a run's page can move the player to a moment, and the player tells the page where it is.
const SEEK = "horsegpt:video-seek";
/** Moves the run's player to a moment (paused) and brings it into view. */
export const seekTo = (ms: number) => window.dispatchEvent(new CustomEvent(SEEK, { detail: ms }));
/** The player listens here. Answers with the function that stops listening. */
export function onSeek(run: (ms: number) => void): () => void {
  const hear = (e: Event) => run((e as CustomEvent<number>).detail);
  window.addEventListener(SEEK, hear);
  return () => window.removeEventListener(SEEK, hear);
}
