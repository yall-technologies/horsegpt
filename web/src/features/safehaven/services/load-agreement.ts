import "server-only";
import { todayIn, ymdIn } from "@/lib/care-dates";
import { memberNames } from "@/lib/data/member-names";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { isUuid } from "@core/forms/read";
import { agreementState } from "../domain/case-state";
import { COLS, type Agreement } from "./rows";

/** One adoption agreement, for the rescue that sent it and the person it was sent to. */
export async function loadAgreement(id: string) {
  if (!isUuid(id)) return null;
  const [{ sb, userId }, tz] = await Promise.all([db(), getTz()]);
  const a = (await loadRows<Agreement>(sb.from("safehaven_agreements").select(COLS.agreement).eq("id", id).limit(1))).rows[0];
  if (!a) return null;
  return { a, day: a.answered_at && ymdIn(a.answered_at, tz), today: todayIn(tz), state: agreementState(a), mine: a.adopter_id === userId, names: await memberNames([a.owner_id, a.adopter_id]) };
}
