import { useSyncExternalStore } from "react";
import { supabaseBrowser } from "@core/supabase/client";
import { CAP_FILE_NAME } from "../config/caps";

// SO-11: posting never gets stuck. A post is handed to this queue and the member goes straight back to the feed,
// which shows it as "Posting…" while big files upload from the phone and the post is sent. The queue lives for the
// browser tab (it survives moving between screens); a failed post keeps its files so "Try again" needs no re-pick.
export type QueuedPost = { id: string; preview: string; state: "posting" | "failed"; error?: string };
type Job = QueuedPost & { form: FormData; big: File[] };

const jobs = new Map<string, Job>();
const listeners = new Set<() => void>();
let snapshot: QueuedPost[] = [];
let onLanded: (() => void) | null = null;
// A post that lands before the feed is listening (fast signal) still gets its refresh once the feed mounts.
let missedLanding = false;

function emit() {
  snapshot = [...jobs.values()].map(({ id, preview, state, error }) => ({ id, preview, state, error }));
  for (const l of listeners) l();
}

async function run(job: Job): Promise<void> {
  job.state = "posting";
  job.error = undefined;
  emit();
  try {
    const stored: { path: string; name: string; type: string }[] = [];
    if (job.big.length) {
      const sb = supabaseBrowser();
      const { data } = await sb.auth.getUser();
      if (!data.user) throw new Error("Sign in again to post.");
      for (const [i, f] of job.big.entries()) {
        const path = `${data.user.id}/${job.id}/big-${i}-${f.name.replace(/[^\w.-]+/g, "_").slice(-CAP_FILE_NAME)}`;
        const { error } = await sb.storage.from("post-media").upload(path, f, { contentType: f.type, upsert: true });
        if (error) throw new Error(/not found/i.test(error.message) ? "Photo and video storage isn't switched on yet, so nothing was posted." : `${f.name} didn't upload. Check your signal and try again.`);
        stored.push({ path, name: f.name, type: f.type });
      }
    }
    job.form.set("stored", JSON.stringify(stored));
    const res = await fetch("/api/posts", { method: "POST", body: job.form });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new Error(data.error ?? "The post didn't send. Check your signal and try again.");
    jobs.delete(job.id);
    emit();
    if (onLanded) onLanded(); else missedLanding = true;
  } catch (err) {
    job.state = "failed";
    job.error = err instanceof Error ? err.message : "The post didn't send. Try again.";
    emit();
  }
}

export function queuePost(id: string, preview: string, form: FormData, big: File[]) {
  const job: Job = { id, preview, state: "posting", form, big };
  jobs.set(id, job);
  void run(job);
}
export function retryPost(id: string) { const j = jobs.get(id); if (j && j.state === "failed") void run(j); }
export function discardPost(id: string) { jobs.delete(id); emit(); }
export function whenPostLands(fn: (() => void) | null) {
  onLanded = fn;
  if (fn && missedLanding) { missedLanding = false; fn(); }
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const EMPTY: QueuedPost[] = [];
export function useQueuedPosts(): QueuedPost[] {
  return useSyncExternalStore(subscribe, () => snapshot, () => EMPTY);
}
