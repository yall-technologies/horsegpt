import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { OTHER_FEEDS, TRIGGER_FEEDS, type Feed, type SentLine, type TriggerRow } from "../domain/trigger-feeds";

const TIME = { care_notifications: "due_at", notifications: "created_at" } as const;
const REACHED = ["due", "sent", "seen"];

/** When this kind of notice last reached anyone. Only the time is read, never whose it was. */
async function lastSent({ table, kind }: Feed): Promise<{ lastAt: string | null; failed: boolean }> {
  const sb = supabaseService();
  if (!sb) return { lastAt: null, failed: true };
  const time = TIME[table];
  const all = sb.from(table).select(time).eq("kind", kind);
  const { data, error } = await (table === "care_notifications" ? all.in("status", REACHED) : all).order(time, { ascending: false }).limit(1);
  const row = (data as Record<string, string>[] | null)?.[0];
  return { lastAt: row?.[time] ?? null, failed: Boolean(error) };
}

async function line(key: string, label: string, feed: Feed | undefined): Promise<SentLine> {
  return feed ? { key, label, built: true, ...(await lastSent(feed)) } : { key, label, built: false, lastAt: null, failed: false };
}

/** Every card the app was planned to send, and when it last did. Call only after the admin check. */
export async function listSent(): Promise<{ lines: SentLine[]; failed: boolean }> {
  const sb = await supabaseServer();
  const triggers = await loadRows<TriggerRow>(sb.from("proactive_triggers").select("slug, label, status").order("label", { ascending: true }));
  const lines = await Promise.all([
    ...triggers.rows.map((t) => line(t.slug, t.label, TRIGGER_FEEDS[t.slug])),
    ...OTHER_FEEDS.map((o) => line(o.feed.kind, o.label, o.feed)),
  ]);
  return { lines, failed: triggers.state !== "ok" };
}
