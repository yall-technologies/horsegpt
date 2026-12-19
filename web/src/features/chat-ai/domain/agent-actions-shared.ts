import { revalidatePath } from "next/cache";
import type { Outcome } from "./agent-engine-shared";

// Buttons on "do it for me" cards (chat and the AI activity page).
export const done = (o: Outcome) => { revalidatePath("/ai/activity"); return o; };
