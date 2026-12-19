import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing } from "@core/data/safe";
import { myHorsesRpc } from "./horses";

// The member's own incentive / futurity nominations (HorseGPT APP tables program_enrollments, programs,
// program_deadlines; function my_horses, my_program_deadlines). Program details themselves come from the
// published results database (lib/data/results-read.ts: findPrograms, programItems).

export type Got<T> = { ok: true; data: T } | { ok: false; error: string };
export type MyHorse = { id: string; name: string; my_role: string | null };
export type Nomination = {
  id: string; animal_id: string; horse: string; program: string; year: number | null; enrollment_no: string | null; paid_status: string; created_at: string;
};
export type Deadline = { animal_id: string; horse_name: string; program: string; deadline: string; due_on: string; fee_cents: number | null; paid_status: string };

const fail = (e: { code?: string; message?: string } | null, what: string) =>
  ({ ok: false as const, error: isMissing(e) ? `${what} aren't switched on yet.` : `${what} can't be read right now. Try again in a minute.` });

export async function myHorses(): Promise<Got<MyHorse[]>> {
  const sb = await supabaseServer();
  const { data, error } = await myHorsesRpc();
  if (error) return fail(error, "Your horses");
  return { ok: true, data: ((data ?? []) as MyHorse[]).map((h) => ({ id: h.id, name: h.name, my_role: h.my_role })) };
}

export async function myNominations(): Promise<Got<Nomination[]>> {
  const h = await myHorses();
  if (!h.ok) return h;
  if (!h.data.length) return { ok: true, data: [] };
  const names = new Map(h.data.map((x) => [x.id, x.name]));
  const sb = await supabaseServer();
  const { data, error } = await sb.from("program_enrollments")
    .select("id,animal_id,program_name,year,enrollment_no,paid_status,created_at,programs(name)")
    .in("animal_id", [...names.keys()]).order("created_at", { ascending: false }).limit(200);
  if (error) return fail(error, "Your nominations");
  type Row = { id: string; animal_id: string; program_name: string | null; year: number | null; enrollment_no: string | null; paid_status: string; created_at: string; programs: { name: string } | { name: string }[] | null };
  return {
    ok: true,
    data: ((data ?? []) as Row[]).map((r) => {
      const p = Array.isArray(r.programs) ? r.programs[0] : r.programs;
      return { id: r.id, animal_id: r.animal_id, horse: names.get(r.animal_id) ?? "Horse", program: p?.name ?? r.program_name ?? "Program", year: r.year,
        enrollment_no: r.enrollment_no, paid_status: r.paid_status, created_at: r.created_at };
    }),
  };
}

export async function myDeadlines(days = 365): Promise<Got<Deadline[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("my_program_deadlines", { p_days: days });
  if (error) return fail(error, "Deadlines");
  return { ok: true, data: ((data ?? []) as Deadline[]).map((d) => ({ ...d, fee_cents: d.fee_cents == null ? null : Number(d.fee_cents) })) };
}

export async function nominate(o: { animalId: string; program: string; year: number | null; number: string | null; paid: "unpaid" | "paid" }): Promise<Got<null>> {
  const sb = await supabaseServer();
  // Link to the app's own program row when staff have added it (its deadlines then reach the calendar); otherwise keep the name.
  const { data: prog } = await sb.from("programs").select("id").ilike("name", o.program.replace(/[%_\\]/g, "")).limit(1).maybeSingle();
  let dupe = sb.from("program_enrollments").select("id").eq("animal_id", o.animalId);
  dupe = prog ? dupe.eq("program_id", prog.id) : dupe.eq("program_name", o.program);
  dupe = o.year == null ? dupe.is("year", null) : dupe.eq("year", o.year);
  const { data: had } = await dupe.limit(1);
  if (had?.length) return { ok: false, error: "This horse is already nominated to this program for that year." };
  const { error } = await sb.from("program_enrollments").insert({
    animal_id: o.animalId, program_id: prog?.id ?? null, program_name: prog ? null : o.program, year: o.year,
    enrollment_no: o.number, paid_status: o.paid,
  });
  if (error) {
    if (error.code === "42501" || /row-level security/i.test(error.message)) return { ok: false, error: "You can only nominate horses you own or help manage." };
    return { ok: false, error: isMissing(error) ? "Nominations aren't switched on yet." : "The nomination wasn't saved. Try again in a minute." };
  }
  return { ok: true, data: null };
}

export async function removeNomination(id: string): Promise<Got<null>> {
  const sb = await supabaseServer();
  const { error, count } = await sb.from("program_enrollments").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "That nomination wasn't removed. Try again in a minute." };
  return { ok: true, data: null };
}
