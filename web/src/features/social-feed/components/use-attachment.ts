"use client";
import { useEffect, useRef, useState } from "react";
import type { SentFile } from "../domain/extras";
import { kindOfFile, secondsOf } from "../domain/attachment";
import { rehome } from "../domain/post-home";
import { POST_FILES_BUCKET, sendPostFile } from "../domain/post-files-send";

export type Attached = { kind: SentFile["kind"]; name: string; seconds: number | null; url: string | null; path: string | null; file: Blob | null };

/** One long video, sound or document held for a post. It goes up once, when the post is sent. */
export function useAttachment(start: (SentFile & { url?: string | null }) | null, maxMb: number) {
  const [held, setHeld] = useState<Attached | null>(start && { kind: start.kind, name: start.name, seconds: start.seconds, url: start.url ?? null, path: start.path, file: null });
  const made = useRef<string[]>([]);
  useEffect(() => { const urls = made.current; return () => urls.forEach((u) => URL.revokeObjectURL(u)); }, []);

  async function take(file: Blob, name: string, seconds?: number) {
    const url = URL.createObjectURL(file), kind = kindOfFile(file.type);
    made.current.push(url);
    // Held right away: a post sent before its length is known still carries it.
    setHeld({ kind, name, url, file, path: null, seconds: seconds ?? null });
    if (seconds !== undefined) return;
    const length = await secondsOf(url, kind);
    setHeld((h) => (h?.url === url ? { ...h, seconds: length } : h));
  }
  async function sendUp(post: string, home: string): Promise<SentFile | null> {
    if (!held) return null;
    const path = held.path ? await rehome(POST_FILES_BUCKET, held.path, home, post) : held.file ? await sendPostFile(`${home}/${post}`, held.file, held.name, maxMb) : null;
    if (!path) return null;
    setHeld((h) => (h?.url === held.url ? { ...h, path } : h));
    return { path, kind: held.kind, name: held.name, seconds: held.seconds };
  }
  return { held, take, sendUp, clear: () => setHeld(null) };
}
