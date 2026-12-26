"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { ownRef } from "@/lib/horse-ref";
import { getTz } from "@core/config/tz";
import { readTest } from "../domain/dna-test";
import type { StoryState } from "../domain/milestone";
import { editable } from "../services/editable";

/** Adds a DNA test, or changes the one named in the form. */
export async function saveDna(_: StoryState, form: FormData): Promise<StoryState> {
  const read = readTest(form, todayIn(await getTz()));
  if (!read.ok) return read;
  const animal = String(form.get("animal") ?? "");
  const id = String(form.get("id") ?? "");
  const sb = await editable(animal);
  if (!sb || (id && !ownRef(id))) return { ok: false, message: "Only this horse's owners and people with Can edit can change its DNA tests." };
  const table = sb.from("horse_dna_tests");
  const { data, error } = await (id ? table.update(read.values).eq("id", id).eq("animal_id", animal).select("id") : table.insert({ animal_id: animal, ...read.values }).select("id"));
  if (error?.message.includes("HG_LIMIT")) return { ok: false, message: `This horse already has ${/: (\d+)/.exec(error.message)?.[1]} DNA tests, which is the most it can have.` };
  if (error || !data?.length) return { ok: false, message: "It didn't save. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: `${read.values.test} saved.` };
}
