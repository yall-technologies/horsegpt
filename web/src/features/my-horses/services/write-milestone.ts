import "server-only";
import { milestoneProblem, type ReadMilestone } from "../domain/milestone";
import { editable } from "./editable";

type Values = Extract<ReadMilestone, { ok: true }>["values"];
export type Written = { ok: true; id: string } | { ok: false; message: string };

/** Saves a new milestone, or changes the one named, for a member who may edit the horse. */
export async function writeMilestone(animal: string, id: string, values: Values): Promise<Written> {
  const sb = await editable(animal);
  if (!sb) return { ok: false, message: "Only owners and people with Can edit can change this horse's story." };
  const { data, error } = id
    ? await sb.from("horse_milestones").update(values).eq("id", id).eq("animal_id", animal).select("id")
    : await sb.from("horse_milestones").insert({ ...values, animal_id: animal }).select("id");
  return error || !data?.length ? { ok: false, message: milestoneProblem(error?.message ?? "") } : { ok: true, id: data[0]!.id as string };
}
