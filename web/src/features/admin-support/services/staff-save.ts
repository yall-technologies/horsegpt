import "server-only";
import { revalidatePath } from "next/cache";
import { forgetPrompts } from "@core/ai/prompts";
import { forgetLiveSettings } from "@core/policy/live";
import { supabaseServer } from "@core/supabase/server";
import type { FormState } from "../components/reason-form";
import { plainRefusal } from "../domain/plain-refusal";

/** Runs one admin or support change and answers in plain words. The database checks who may do it, the range and the reason. */
export async function staffSave<T = unknown>(
  fn: string, args: Record<string, unknown>, after: { path: string; done: string | ((answer: T) => string) },
): Promise<FormState> {
  const sb = await supabaseServer();
  const { data, error } = await sb.schema("horsegpt").rpc(fn, args);
  if (error) return { error: plainRefusal(error.message) };
  forgetLiveSettings();
  forgetPrompts();
  revalidatePath(after.path);
  return { done: typeof after.done === "string" ? after.done : after.done(data as T) };
}
