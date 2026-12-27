import "server-only";
import { db } from "@core/data/db";

/** Whether the owner lists this horse as insured today. The database answers yes or no and nothing else about the policy. */
export async function horseInsured(animalId: string): Promise<boolean> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("horse_insured", { p_animal: animalId });
  if (error) console.error("[insurance] insured line:", error.message);
  return data === true;
}
