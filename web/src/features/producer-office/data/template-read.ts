import "server-only";
import { db, loaded } from "@core/data/db";

export type Template = { id: string; name: string; about: string | null };
export async function activeTemplates(): Promise<Template[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data, error } = await sb.from("event_templates").select("id,name,about").eq("active", true).order("sort").order("name");
  return loaded(data as Template[] | null, error, "event_templates").rows;
}
