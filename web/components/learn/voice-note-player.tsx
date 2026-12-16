"use client";
import { BigPlayer } from "./big-player";
import { voicePlayed } from "@/app/(app)/learn/actions";

// A received voice note: arena-sized controls; the coach sees when it was first played.
export function VoiceNotePlayer({ id, src, title, mine }: { id: string; src: string; title: string; mine: boolean }) {
  return <BigPlayer src={src} title={title} compact={mine} onFirstPlay={mine ? undefined : () => { void voicePlayed(id).catch(() => {}); }} />;
}
