import { type FactRead, type FileRead, FileReadSchema } from "./extract-core-shared.ts";
import { maskPrivate } from "./mask-private.ts";
import { repairFileRead } from "./repair-file-read.ts";

function maskRead(read: FileRead): FileRead {
  const f = (x: FactRead): FactRead => ({ ...x, value: x.value == null ? null : maskPrivate(x.value), quote: maskPrivate(x.quote) });
  const h = read.horse;
  return {
    ...read,
    horse: { name: f(h.name), reg_no: f(h.reg_no), breed: f(h.breed), color: f(h.color), sex: f(h.sex), foal_date: f(h.foal_date), foaled_in: f(h.foaled_in), conception: f(h.conception) },
    people: read.people.map((p) => ({ ...p, name: maskPrivate(p.name) })),
  };
}


export function parseFileRead(raw: unknown): FileRead | null {
  const r = FileReadSchema.safeParse(raw);
  if (!r.success) { const fixed = FileReadSchema.safeParse(repairFileRead(raw)); return fixed.success ? maskRead(fixed.data) : null; }
  return r.success ? maskRead(r.data) : null;
}
