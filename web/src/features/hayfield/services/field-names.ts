import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import type { Field } from "./rows";

export type FieldName = Pick<Field, "id" | "name">;
/** The names of the fields in use, for picking one in a form. */
export async function fieldNames(): Promise<FieldName[]> {
  const { sb } = await db();
  return (await loadRows<FieldName>(sb.from("hayfield_fields").select("id,name").eq("status", "active").order("name").limit(LIST.fields))).rows;
}
