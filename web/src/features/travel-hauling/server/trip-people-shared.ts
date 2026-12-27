import "server-only";
import { revalidatePath } from "next/cache";

export const NAME_MAX = 80;
export function refresh(trip: string | null) {
  if (trip) revalidatePath(`/travel/trips/${trip}`);
  revalidatePath("/travel");
}
