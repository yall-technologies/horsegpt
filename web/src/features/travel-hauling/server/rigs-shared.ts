import "server-only";
import { revalidatePath } from "next/cache";

export const refresh = () => revalidatePath("/travel/rigs", "layout");
