import "server-only";
import { cache } from "react";
import { todayIn } from "@/lib/care-dates";
import { landRights } from "@/lib/data/land-rights";
import { memberNames } from "@/lib/data/member-names";
import { getTz } from "@core/config/tz";
import { getLang } from "@core/i18n/server";
import { db } from "@core/data/db";
import { openFiles } from "@core/data/keep-file";
import { loadRows } from "@core/data/safe";
import { isUuid } from "@core/forms/read";
import { LIST } from "../config/limits";
import { loadKinds } from "./load-kinds";
import { isLost } from "../domain/pet-days";
import { COLS, type Care, type LostContact, type Pet, type Private } from "./rows";

/** One pet. Anyone allowed to see its page gets the page; its care and private notes come back only for its people and a sitter during the sit. */
export const loadPet = cache(async (id: string) => {
  if (!isUuid(id)) return null;
  const [{ sb }, tz, lang, rights, kinds] = await Promise.all([db(), getTz(), getLang(), landRights(), loadKinds()]);
  const [pet, own, care, may] = await Promise.all([
    loadRows<Pet>(sb.from("barnpets_animals").select(COLS.pet).eq("id", id).limit(1)),
    loadRows<Private>(sb.from("barnpets_private").select(COLS.private).eq("pet_id", id).limit(1)),
    loadRows<Care>(sb.from("barnpets_care").select(COLS.care).eq("pet_id", id).order("done_on", { ascending: false, nullsFirst: true }).limit(LIST.care)),
    sb.rpc("pet_can", { p_pet: id, p_need: "care" }),
  ]);
  const p = pet.rows[0];
  if (!p) return null;
  const mine = p.owner_id === rights.me;
  const [photos, names, contact] = await Promise.all([openFiles([p.photo_path]), memberNames([p.owner_id, ...care.rows.map((c) => c.logged_by)]),
    isLost(p) && !mine ? loadRows<LostContact>(sb.rpc("pet_lost_contact", { p_pet: id })) : { rows: [], state: "ok" as const }]);
  const due = care.rows.filter((c) => !c.closed_at && c.next_due_on).sort((a, b) => String(a.next_due_on).localeCompare(String(b.next_due_on)));
  return {
    p, today: todayIn(tz), tz, lang, kinds, photo: p.photo_path ? photos.get(p.photo_path) ?? null : null, names, mine, tell: contact.rows[0] ?? null, me: rights.me, mayEdit: rights.may(p), mayCare: may.data === true,
    own: own.rows[0] ?? null, due, history: care.rows.filter((c) => c.done_on), failed: contact.state === "error" || own.state === "error" || care.state === "error" || Boolean(may.error),
  };
});
export type OnePet = NonNullable<Awaited<ReturnType<typeof loadPet>>>;
