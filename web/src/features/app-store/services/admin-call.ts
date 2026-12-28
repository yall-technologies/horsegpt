import "server-only";
import { revalidatePath } from "next/cache";
import { isStudioAdminNow } from "@features/admin-studio/server";
import { appCall, type AppCallResult } from "./app-call";

/** One admin database call: checks who is asking, adds the reason from the form, and refreshes the admin screens. */
export async function adminCall<T = null>(fn: string, args: Record<string, unknown>, sub = ""): Promise<AppCallResult<T>> {
  if (!(await isStudioAdminNow())) return { ok: false, error: "Only an admin can do that. Sign in again." };
  const result = await appCall<T>(fn, args);
  if (result.ok) {
    for (const base of ["/admin/apps", "/studio/apps"]) {
      revalidatePath(base);
      if (sub) revalidatePath(`${base}/${sub}`);
    }
  }
  return result;
}
