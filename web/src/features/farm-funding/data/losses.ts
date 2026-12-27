import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Book } from "@features/money";
import { signedLinks } from "@features/uploads-documents/server";
import type { Loss, LossPhoto } from "../domain/loss";

type Row = {
  id: string; created_by: string; barn_id: string | null; program_id: string | null; kind: string; cause: string; happened_on: string; until_on: string | null; what: string; animal_id: string | null; how_many: number | null; weight_lb: number | null;
  worth_cents: number | null; place: string | null; witness: string | null; told_on: string | null; notes: string | null;
};

/** The open book's losses, newest first, or the one asked for. */
export async function lossesOf(book: Book, only?: string): Promise<Loaded<Loss>> {
  const { sb } = await db();
  let all = sb.from("fund_losses").select("id,created_by,barn_id,program_id,kind,cause,happened_on,until_on,what,animal_id,how_many,weight_lb,worth_cents,place,witness,told_on,notes").order("happened_on", { ascending: false });
  if (only) all = all.eq("id", only);
  const r = await loadRows<Row>(book.barnId ? all.eq("barn_id", book.barnId) : all.is("barn_id", null).eq("created_by", book.ownerId));
  return {
    state: r.state,
    rows: r.rows.map((l) => ({
      id: l.id, barnId: l.barn_id, ownerId: l.created_by, programId: l.program_id, kind: l.kind, cause: l.cause, day: l.happened_on, until: l.until_on, what: l.what, horseId: l.animal_id, howMany: l.how_many, weightLb: l.weight_lb,
      worthCents: l.worth_cents, place: l.place, witness: l.witness, toldOn: l.told_on, notes: l.notes,
    })),
  };
}
/** The names of the horses on this book's losses, also one since sold. */
export async function lossHorses(book: Book): Promise<Map<string, string>> {
  const { sb } = await db();
  const r = await loadRows<{ animal_id: string; name: string }>(sb.rpc("fund_horse_names", { p_owner: book.ownerId, p_barn: book.barnId }));
  return new Map(r.rows.map((h) => [h.animal_id, h.name]));
}
/** A loss's photos and papers. A file whose link couldn't be made keeps its name. */
export async function photosOf(lossId: string): Promise<Loaded<LossPhoto>> {
  const { sb } = await db();
  const r = await loadRows<{ id: string; file_path: string; file_name: string }>(sb.from("fund_loss_photos").select("id,file_path,file_name").eq("loss_id", lossId).order("created_at"));
  const links = await signedLinks(r.rows.map((p) => p.file_path));
  return { state: r.state, rows: r.rows.map((p) => ({ id: p.id, name: p.file_name, url: links[p.file_path] ?? null })) };
}
