import "server-only";
import { AppHorse, COLS, Sb, like } from "../domain/app-records-shared";

export async function findAppHorses(sb: Sb, name: string, limit = 10): Promise<AppHorse[]> {
  const { data, error } = await sb.from("animals").select(COLS).is("hidden_at", null)
    .or(`name.ilike.${like(name)},barn_name.ilike.${like(name)}`).limit(limit);
  if (error) { console.error("app horses", error.message); return []; }
  return (data ?? []) as AppHorse[];
}
