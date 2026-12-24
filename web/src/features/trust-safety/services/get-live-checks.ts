import "server-only";
import { supabaseService } from "@core/supabase/service";
import { shortCached } from "@core/data/user-cache";
import { monthlyCap } from "@core/ai";
import type { LiveCheck } from "../domain/status-words";

const KEEP_MS = 30_000;
const GIVE_UP_MS = 4_000;
const SIGN_IN_HEALTH = "/auth/v1/health";

const inTime = (work: () => PromiseLike<boolean>) =>
  Promise.race([Promise.resolve().then(work).catch(() => false), new Promise<boolean>((done) => { setTimeout(() => done(false), GIVE_UP_MS); })]);

async function signInAnswers() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return Boolean(url && key) && (await fetch(`${url}${SIGN_IN_HEALTH}`, { headers: { apikey: key! }, cache: "no-store" })).ok;
}

/** Asks the real parts of the app if they answer. Kept 30 seconds, so a rush of worried visitors can't add to the load. */
export async function getLiveChecks(): Promise<LiveCheck[]> {
  return shortCached("status:checks", KEEP_MS, async () => {
    const sb = supabaseService();
    const [records, files, signIn, ai] = await Promise.all([
      inTime(async () => Boolean(sb) && !(await sb!.from("system_settings").select("key").limit(1)).error),
      inTime(async () => Boolean(sb) && !(await sb!.storage.listBuckets()).error),
      inTime(signInAnswers),
      inTime(async () => !(await monthlyCap()).paused),
    ]);
    return [{ name: "Records", ok: records }, { name: "Photos and files", ok: files }, { name: "Sign-in", ok: signIn }, { name: "AI chat", ok: ai }];
  });
}
