import "server-only";
import { TEXT } from "../config/limits";
import { editable } from "./editable";

/** Replaces the About text in a horse's story and hands back what was there, so it can be put back. */
export async function writeAbout(animal: string, about: string | null): Promise<{ ok: true; before: string | null } | { ok: false; message: string }> {
  const sb = await editable(animal);
  if (!sb) return { ok: false, message: "Only owners and people with Can edit can change this horse's story." };
  const was = await sb.from("horse_life").select("about").eq("animal_id", animal).maybeSingle();
  const { error } = was.error ? was : await sb.from("horse_life").upsert({ animal_id: animal, about: about?.trim().slice(0, TEXT.story) || null }, { onConflict: "animal_id" });
  return error ? { ok: false, message: "It didn't save. Check your signal and try again." } : { ok: true, before: (was.data?.about as string | null) ?? null };
}
