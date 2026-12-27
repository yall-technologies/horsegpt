"use server";
import { getTz } from "@core/config/tz";
import { after, runDoor, saveRow } from "@core/data/rows";
import { cents, day, id, LOST, num, pick, say, text, typedButBad, words, type FormResult } from "@core/forms/read";
import { addDays } from "@/lib/care-dates";
import { FIELD, keysOf, LEASE_USE, RENT_BASIS, RENT_EVERY, SIDE } from "../config/limits";
import { loadRules } from "../services/load-rules";

/** Adds a lease or changes one, then writes the rent dates it still owes. Paid rent is never touched. */
export async function saveLease(_: FormResult, f: FormData): Promise<FormResult> {
  const rowId = id(f, "id"), parcel = id(f, "parcel_id"), who = text(f, "other_name", FIELD.line), starts = day(f, "starts_on"), ends = day(f, "ends_on");
  const side = pick(f, "side", keysOf(SIDE)), use = pick(f, "lease_use", keysOf(LEASE_USE)), every = pick(f, "rent_every", keysOf(RENT_EVERY)), basis = pick(f, "rent_basis", keysOf(RENT_BASIS));
  const rent = cents(f, "rent"), units = num(f, "units"), renew = day(f, "renew_by"), renewMoved = renew !== day(f, "renew_was");
  if (!parcel || !side || !use || !every || !basis) return say(false, LOST);
  if (!who) return say(false, "Type the name of the person or business on the other side of the lease.");
  if (!starts) return say(false, "Pick the day the lease starts.");
  if (ends && ends < starts) return say(false, "The lease can't end before it starts.");
  if (typedButBad(f, "rent", rent) || typedButBad(f, "units", units)) return say(false, "Type the rent and the count as numbers.");
  if (rent && basis !== "flat" && !units) return say(false, basis === "acre" ? "Type how many acres are rented." : "Type how many head.");
  const before = ends ? addDays(ends, -(await loadRules()).renewDays) : null;
  const saved = await saveRow("acrebook_leases", rowId, {
    ...(rowId ? { status: f.get("ended") ? "ended" : "active", ...(renewMoved ? { renew_done_at: null } : {}) } : {}), parcel_id: parcel, side, lease_use: use, other_name: who, other_contact: words(f, "other_contact", FIELD.contact), starts_on: starts, ends_on: ends,
    rent_cents: rent, rent_every: every, rent_basis: basis, units, terms: words(f, "terms", FIELD.terms), renew_by: renew ?? (rowId ? null : before && before > starts ? before : null), tz: await getTz(),
  });
  if (!saved.ok) return after(saved, "");
  const planned = await runDoor<number>("acre_rent_schedule", { p_lease: saved.id });
  if (!planned.ok) return say(false, `The lease is saved, but its rent dates aren't. ${planned.error}`);
  return after(planned, planned.id > 0 ? "The lease is saved, and its rent dates are in the list and in Today." : "The lease is saved.", "/acres", "/acres/[id]");
}
