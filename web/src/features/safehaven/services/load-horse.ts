import "server-only";
import { cache } from "react";
import { todayIn } from "@/lib/care-dates";
import { landRights } from "@/lib/data/land-rights";
import { memberNames } from "@/lib/data/member-names";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { isUuid } from "@core/forms/read";
import { liveText } from "@core/policy/live";
import { LIST } from "../config/limits";
import { loadChoices } from "./load-choices";
import { COLS, type Agreement, type Foster, type Horse, type Note } from "./rows";

/** One rescue horse with its notes, foster home and agreements. Null when it isn't there or isn't the member's to see. */
export const loadHorse = cache(async (id: string) => {
  if (!isUuid(id)) return null;
  const [{ sb }, tz, rights, terms] = await Promise.all([db(), getTz(), landRights(), liveText("safehaven_terms")]);
  const [horse, notes, agreements, choices] = await Promise.all([
    loadRows<Horse>(sb.from("safehaven_cases").select(COLS.horse).eq("id", id).limit(1)),
    loadRows<Note>(sb.from("safehaven_notes").select(COLS.note).eq("case_id", id).order("on_date", { ascending: false }).order("created_at", { ascending: false }).limit(LIST.notes)),
    loadRows<Agreement>(sb.from("safehaven_agreements").select(COLS.agreement).eq("case_id", id).order("created_at", { ascending: false }).limit(LIST.agreements)),
    loadChoices(),
  ]);
  const h = horse.rows[0];
  if (!h) return null;
  const [foster, names] = await Promise.all([
    h.foster_id ? loadRows<Foster>(sb.from("safehaven_fosters").select(COLS.foster).eq("id", h.foster_id).limit(1)) : { rows: [], state: "ok" as const },
    memberNames([...agreements.rows.map((a) => a.adopter_id), ...notes.rows.map((n) => n.owner_id)]),
  ]);
  return {
    h, today: todayIn(tz), me: rights.me, mayEdit: rights.may(h), runs: rights.runs(h), owns: h.owner_id === rights.me, notes: notes.rows, agreements: agreements.rows, foster: foster.rows[0] ?? null, names, choices, terms,
    failed: [notes, agreements, foster].some((r) => r.state === "error"),
  };
});
export type OneHorse = NonNullable<Awaited<ReturnType<typeof loadHorse>>>;
