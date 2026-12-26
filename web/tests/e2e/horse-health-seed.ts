import { sql } from "./helpers";

/** One health record on a horse, written by its owner, straight in the test database. */
export async function healthRecord(horse: string, r: { area?: string; kind: string; on?: string; title?: string; details?: Record<string, unknown>; onlyMe?: boolean }) {
  await sql(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, details, only_me, created_by)
    select id, $2, $3, coalesce($4::date, current_date), $5, $6::jsonb, $7, owner_id from horsegpt.animals where id = $1`,
  [horse, r.area ?? "health", r.kind, r.on ?? null, r.title ?? null, JSON.stringify(r.details ?? {}), r.onlyMe ?? false]);
}
