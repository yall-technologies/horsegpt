import "server-only";
import { editable } from "./editable";

/** Closes a horse's open alert. */
export async function closeAlert(animal: string): Promise<boolean> {
  const sb = await editable(animal);
  return sb ? !(await sb.rpc("horse_alert_found", { p_animal: animal })).error : false;
}
