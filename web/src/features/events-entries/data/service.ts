import "server-only";
import type { supabaseService } from "@core/supabase/service";

export type Svc = NonNullable<ReturnType<typeof supabaseService>>;
/** The answer of a service call, or an error with the database's own words. */
export async function must<T>(call: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await call;
  if (error) throw new Error(error.message);
  return data as T;
}
