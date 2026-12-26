import "server-only";
import { revalidatePath } from "next/cache";

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const PLACES = ["/health", "/health/shots", "/health/papers", "/health/medicine", "/barn/stock", "/care", "/calendar", "/today", "/reminders"];

/** Every screen that shows a horse's records reads them fresh after a change. */
export async function showAgain(animalId?: string | null) {
  for (const p of PLACES) revalidatePath(p);
  if (animalId && isUuid(animalId)) for (const p of [`/care/${animalId}`, `/horses/${animalId}`]) revalidatePath(p, "layout");
}
