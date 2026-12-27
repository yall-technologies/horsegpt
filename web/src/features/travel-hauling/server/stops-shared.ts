import "server-only";
import { revalidatePath } from "next/cache";

export const GONE = "That stop isn't there any more.";
export function refresh(stop: string | null) {
  revalidatePath("/travel/stops");
  if (stop) revalidatePath(`/travel/stops/${stop}`);
}
