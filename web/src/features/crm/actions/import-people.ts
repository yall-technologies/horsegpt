"use server";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import type { ImportRow } from "../domain/read-rows";
import { CRM_WORDS } from "../domain/words";

type Counts = { added: number; already: number; unreadable: number };

const word = (row: unknown, key: keyof ImportRow): string => String((row as Partial<ImportRow> | null)?.[key] ?? "");
const rowOf = (row: unknown): ImportRow => ({ name: word(row, "name"), phone: word(row, "phone"), email: word(row, "email"), tag: word(row, "tag"), about: word(row, "about") });

function rowsOf(json: string): ImportRow[] | null {
  try {
    const rows: unknown = JSON.parse(json);
    return Array.isArray(rows) && rows.length ? rows.map(rowOf) : null;
  } catch {
    return null;
  }
}

export async function importPeople(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page"), rows = rowsOf(text(f, "rows"));
  if (!page || !rows) return STALE;
  const r = await send<Counts[]>("crm_import", { p_page: page, p_rows: rows }, CRM_WORDS);
  const n = r.ok ? r.data[0] : null;
  const said = n ? `Added ${n.added}. Already on your list: ${n.already}. Couldn't read: ${n.unreadable}.` : "Brought in.";
  return told(r, said, "/crm", `/crm?page=${page}`);
}
