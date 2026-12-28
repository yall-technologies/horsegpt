"use server";
import { id, refuse, type Result } from "../domain/form";
import { act } from "../services/act";

export async function addWatcher(_: Result, f: FormData): Promise<Result> {
  const breeding = id(f, "breeding"), person = id(f, "person");
  return breeding && person ? act("foal_watch_add", { p_breeding: breeding, p_user: person }, "Added. They were told.") : refuse("Pick a person first.");
}
