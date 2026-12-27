import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";

export type StateSign = { state: string; name: string; cite: string | null; source_url: string | null; sign_text: string | null; checked_on: string | null };
/** Each state's horse liability law, by name. */
export async function stateSigns(): Promise<Loaded<StateSign>> {
  const { sb } = await db();
  return loadRows<StateSign>(sb.from("legal_notices").select("state,name,cite,source_url,sign_text,checked_on").order("name"));
}
