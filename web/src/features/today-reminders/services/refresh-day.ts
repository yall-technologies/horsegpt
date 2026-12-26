import "server-only";
import { revalidatePath } from "next/cache";

const PAGES = ["/reminders", "/today", "/calendar", "/care", "/health/shots", "/areas"];

/** Every screen that lists dates shows the change on its next view. */
export function refreshDay() {
  for (const p of PAGES) revalidatePath(p);
  revalidatePath("/calendar/[id]", "page");
  revalidatePath("/areas/[slug]", "page");
  revalidatePath("/care/[horseId]", "page");
}
