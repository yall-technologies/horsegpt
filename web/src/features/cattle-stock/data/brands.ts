import "server-only";
import { readRows } from "./call";

type Row = { id: string; brand_label: string; reads_as: string | null };
/** The brands an animal can carry, for the pick list on its form. The brand screens keep them. */
export async function brandOptions(): Promise<{ id: string; label: string }[]> {
  const { rows } = await readRows<Row>("brandbook_marks", (sb, a, b) => sb.from("brandbook_marks").select("id,brand_label,reads_as").order("brand_label").order("id").range(a, b));
  return rows.map((r) => ({ id: r.id, label: r.reads_as ? `${r.brand_label} (${r.reads_as})` : r.brand_label }));
}
