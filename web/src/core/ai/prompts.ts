import "server-only";
import { supabaseService } from "@core/supabase/service";

// The AI's instructions live in horsegpt.prompts (versioned; admins publish with prompt_publish). Code only fills the
// {{placeholders}} a prompt names, from lists that code owns (tool names, kinds). A missing prompt stops the caller.
export type PromptKey =
  | "chat.system" | "chat.lang_es" | "chat.shortcuts" | "chat.agent" | "wiki.extract_facts"
  | "chat.source_rule" | "chat.parents" | "chat.no_guess" | "chat.write_now" | "chat.check_note"
  | "chat.check_looked_up" | "chat.check_look_up" | "chat.check_review" | "chat.check_missing" | "chat.check_unproven" | "chat.care_facts" | "chat.app_help"
  | "uploads.extract" | "uploads.flyer" | "uploads.coggins" | "money.receipt_read";

const CACHE_MS = 60_000;
const cache = new Map<PromptKey, { at: number; body: string }>();

export class PromptMissing extends Error {}

async function body(key: PromptKey): Promise<string> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.body;
  const sb = supabaseService();
  if (!sb) throw new PromptMissing("prompts: no server key");
  const { data, error } = await sb.from("prompts").select("body").eq("key", key).eq("active", true).maybeSingle();
  if (error || !data) throw new PromptMissing(`prompt ${key} is missing${error ? `: ${error.message}` : ""}`);
  const text = (data as { body: string }).body;
  cache.set(key, { at: Date.now(), body: text });
  return text;
}

// Fills {{name}} from vars. A placeholder with no value is left out loudly, so a renamed one is noticed.
export function fillPrompt(text: string, vars: Record<string, string> = {}) {
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const v = vars[name];
    if (v === undefined) throw new PromptMissing(`prompt value {{${name}}} was not given`);
    return v;
  });
}

export const promptText = body;

export async function livePrompt(key: PromptKey, vars: Record<string, string> = {}) {
  return fillPrompt(await body(key), vars);
}

export function forgetPrompts() { cache.clear(); }
