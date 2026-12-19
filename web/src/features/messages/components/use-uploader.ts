"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@core/supabase/client";
import { sendAttachmentsAction } from "../actions/send-attachments-action";
import { BYTES_PER_MB, type Attachment } from "../domain/attachment";

// Uploads pieces to the conversation's folder (dm-media/<conversation>/<me>/...) and sends them in one message with a
// phone-made id, so Retry never doubles. With a page it goes out as a page update (followers told). Limits come from
// the admin panel.
export function useUploader(threadId: string, fileMb: number, page?: string) {
  const router = useRouter();
  const clientId = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function put(blob: Blob, name: string): Promise<string> {
    if (blob.size > fileMb * BYTES_PER_MB) throw new Error(`Files can be up to ${fileMb} MB.`);
    const sb = supabaseBrowser();
    const { data } = await sb.auth.getUser();
    if (!data.user) throw new Error("Sign in again, then try.");
    const path = `${threadId}/${data.user.id}/${crypto.randomUUID()}-${name.replace(/[^\w.-]/g, "_")}`;
    const up = await sb.storage.from("dm-media").upload(path, blob, { contentType: blob.type || undefined });
    if (up.error) throw new Error("The file didn't upload. Check your signal and try again.");
    return path;
  }

  async function send(files: Attachment[], transcript: string | null = null, viewOnce = false): Promise<boolean> {
    clientId.current ??= crypto.randomUUID();
    const r = await sendAttachmentsAction({ thread: threadId, body: "", files, transcript, clientId: clientId.current, viewOnce, page });
    if (r.error) { setError(r.error); return false; }
    clientId.current = null;
    router.refresh();
    return true;
  }

  // Runs one upload-and-send job with the busy flag and a plain error line.
  async function run(job: () => Promise<Attachment[] | null>, transcript: string | null = null, viewOnce = false): Promise<boolean> {
    if (busy) return false;
    setBusy(true); setError(null);
    try {
      const files = await job();
      return files ? await send(files, transcript, viewOnce) : false;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, setError, put, run };
}
