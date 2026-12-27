import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { TEMPLATE_COLUMNS, type Template } from "../domain/template";

/** The contract library in its Admin order, or one contract. */
export async function templates(only?: string): Promise<Loaded<Template>> {
  const { sb } = await db();
  const all = sb.from("legal_templates").select(TEMPLATE_COLUMNS);
  return loadRows<Template>((only ? all.eq("key", only) : all).order("sort_order").order("name"));
}
