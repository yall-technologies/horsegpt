import "server-only";
import { listBreedings } from "@/lib/data/breeding";
import { regNumbers } from "./reg-numbers";

/** Every breeding of one stallion, each with the mare's real registration number. */
export async function loadReport(stallionId: string) {
  const all = await listBreedings({ stallionId });
  const numbers = await regNumbers(all.rows.map((b) => b.id));
  return { ...all, rows: all.rows.map((b) => ({ ...b, mare_number: numbers.get(b.id)?.mare ?? null })) };
}
