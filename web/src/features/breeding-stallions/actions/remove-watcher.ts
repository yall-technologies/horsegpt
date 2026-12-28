"use server";
import { id, refuse, type Result } from "../domain/form";
import { act } from "../services/act";

const MISSING = "That watch wasn't found.";
export async function removeWatcher(_: Result, f: FormData): Promise<Result> {
  const breeding = id(f, "breeding"), person = id(f, "person");
  return breeding && person ? act("foal_watch_remove", { p_breeding: breeding, p_user: person }, "Taken off this watch.") : refuse(MISSING);
}
