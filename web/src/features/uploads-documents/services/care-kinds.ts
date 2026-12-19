import "server-only";
import { db } from "@core/data/db";

export type RecordKind = { kind: string; areaCode: string; name: string };

export async function careKinds(): Promise<RecordKind[]> {
  const { sb } = await db();
  const { data } = await sb.from("care_record_kinds").select("kind,area_code,name").limit(300);
  return ((data ?? []) as { kind: string; area_code: string; name: string }[]).map((k) => ({ kind: k.kind, areaCode: k.area_code, name: k.name }));
}
