import "server-only";
import { getTz } from "@core/config/tz";
import { teamPowers } from "@/lib/barn-team";
import { ymdIn } from "@/lib/care-dates";
import { cookies } from "next/headers";
import { me, myBarns, type MyBarn } from "@/lib/data/barn-team";
import { chooseBarn, PICKED_BARN } from "@/lib/data/work-barn";

export type Powers = ReturnType<typeof teamPowers> & { money: boolean };
export type BarnView = { barns: MyBarn[]; barn: MyBarn | null; can: Powers; me: string | null; tz: string; today: string; nowHm: string; state: "ok" | "missing" | "error" };
export type Asked = Promise<Record<string, string | string[] | undefined>>;
const NOTHING: Powers = { owner: false, manage: false, team: false, edit: false, money: false };

/** The barn a screen is about: the one in the address, else the first one. Every barn screen starts here. */
export async function barnView(asked: Asked): Promise<BarnView & { sp: Record<string, string> }> {
  const [sp, tz, barns, user, jar] = await Promise.all([asked, getTz(), myBarns(), me(), cookies()]);
  const barn = chooseBarn(barns.rows, typeof sp.barn === "string" ? sp.barn : undefined, jar.get(PICKED_BARN)?.value);
  const now = new Date();
  const powers = barn ? teamPowers(barn) : NOTHING;
  return {
    sp: Object.fromEntries(Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : []))),
    barns: barns.rows, barn, me: user, tz, today: ymdIn(now, tz), state: barns.state,
    nowHm: now.toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }),
    can: { ...powers, money: powers.owner || (powers.team && Boolean(barn?.can_see_money)) },
  };
}
