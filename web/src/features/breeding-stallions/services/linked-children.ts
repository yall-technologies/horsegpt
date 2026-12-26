import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";

const ids = (data: unknown): string[] => (Array.isArray(data) ? data.map(String) : []);

/** The members under 18 whose linked parent I am, and the horses they own. */
export const linkedChildren = cache(async (): Promise<{ people: string[]; horses: string[] }> => {
  const sb = await supabaseServer();
  const [people, horses] = await Promise.all([sb.rpc("my_linked_children"), sb.rpc("my_children_horses")]);
  return { people: ids(people.data), horses: ids(horses.data) };
});
