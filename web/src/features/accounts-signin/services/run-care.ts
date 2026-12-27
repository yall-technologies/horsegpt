import "server-only";
import { revalidatePath } from "next/cache";
import type { CareState } from "../domain/account-care";

/** Answers a small form after the database had its say, and refreshes the page it sits on. */
export async function runCare(call: PromiseLike<{ error: { message: string } | null }>, path: string, done: string, failed: (message: string) => string): Promise<CareState> {
  const { error } = await call;
  if (error) return { error: failed(error.message) };
  revalidatePath(path);
  return { done };
}
