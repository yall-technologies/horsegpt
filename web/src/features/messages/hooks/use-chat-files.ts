"use client";
import { useCallback, useState } from "react";
import { supabaseBrowser } from "@core/supabase/client";
import { withoutLocation } from "@core/photos/strip-location";
import { fileKindOf, filePath, fileProblem } from "../domain/chat-file";
import type { ChatFile } from "../domain/types";

export type PickedFile = { id: string; file: File; view: string; state: "sending" | "ready" | "failed"; sent?: ChatFile; alt: string; seconds?: number };
type Limits = { files: number; fileMb: number };
const BUCKET = "dm-media";

/** Photos, videos and papers picked for the next message. Each one goes up as soon as it is picked, with its location taken out. */
export function useChatFiles(chat: string, me: string, { files: most, fileMb }: Limits) {
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const change = useCallback((id: string, to: Partial<PickedFile>) => setPicked((l) => l.map((p) => (p.id === id ? { ...p, ...to } : p))), []);

  const upload = useCallback(async (p: Pick<PickedFile, "id" | "file" | "seconds">): Promise<ChatFile | null> => {
    change(p.id, { state: "sending" });
    const path = filePath(chat, me, p.file.name || "file", p.id);
    const kind = fileKindOf(p.file.type);
    const store = supabaseBrowser().storage;
    const send = async () => store.from(BUCKET).upload(path, await withoutLocation(p.file), { contentType: p.file.type.split(";")[0] });
    const up = await send().catch(() => null);
    if (!up || !kind || (up.error && !/exists/i.test(up.error.message))) { change(p.id, { state: "failed" }); return null; }
    const sent: ChatFile = { kind, path, name: p.file.name, seconds: p.seconds };
    change(p.id, { state: "ready", sent });
    return sent;
  }, [change, chat, me]);

  const add = useCallback((list: readonly File[]) => {
    const bad = list.map((f) => fileProblem(f, fileMb)).find(Boolean);
    const good = list.filter((f) => !fileProblem(f, fileMb)).slice(0, Math.max(0, most - picked.length));
    setProblem(bad ?? (picked.length + list.length > most ? `One message holds up to ${most} files.` : null));
    const fresh = good.map((file): PickedFile => ({ id: crypto.randomUUID(), file, view: URL.createObjectURL(file), state: "sending", alt: "" }));
    setPicked((l) => [...l, ...fresh]);
    fresh.forEach((p) => void upload(p));
  }, [fileMb, most, picked.length, upload]);

  const drop = (id: string) => setPicked((l) => l.filter((p) => { if (p.id === id) URL.revokeObjectURL(p.view); return p.id !== id; }));
  const clear = () => setPicked((l) => { l.forEach((p) => URL.revokeObjectURL(p.view)); return []; });
  return {
    picked, problem, add, drop, clear, retry: upload, describe: (id: string, alt: string) => change(id, { alt }),
    ready: picked.every((p) => p.state === "ready"),
    attachments: picked.flatMap((p) => (p.sent ? [{ ...p.sent, alt: p.alt.trim() || undefined }] : [])),
    /** A voice message goes up by itself, without waiting in the tray. */
    uploadNow: (file: File, seconds: number) => upload({ id: crypto.randomUUID(), file, seconds }),
  };
}
