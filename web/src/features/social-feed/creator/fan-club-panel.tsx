import Link from "next/link";
import { socialSwitch } from "../config/switches";
import { myClubs, tiersOf } from "./creator-data";
import { OneTap } from "./creator-forms";

// On a member page: their Fan Club levels. Free levels join here; paid levels join through Plans and Billing checkout.
export async function FanClubPanel({ owner, self }: { owner: string; self: boolean }) {
  if (!(await socialSwitch("social_fan_club"))) return null;
  const [tiers, mine] = await Promise.all([tiersOf(owner), myClubs()]);
  const open = tiers.rows.filter((t) => t.active);
  if (!open.length) return self ? <p><Link href="/studio/earnings" className="inline-flex min-h-12 items-center font-semibold">Turn on Fan Club</Link></p> : null;
  return (
    <section className="grid gap-2" aria-labelledby="fan-h">
      <h2 id="fan-h">Fan Club</h2>
      <ul className="grid gap-2">
        {open.map((t) => (
          <li key={t.id} className="grid gap-1 rounded-[14px] border border-line p-3">
            <p className="font-semibold">{t.name}{t.price_ref ? "" : " · Free"}</p>
            {t.perks && <p className="text-[15px] text-muted long-text">{t.perks}</p>}
            {self ? <Link href="/studio/earnings" className="inline-flex min-h-12 items-center font-semibold">Manage</Link>
              : mine.has(t.id) ? <OneTap what="leave" hidden={{ tier: t.id }} label="Leave" on />
              : t.price_ref ? <p className="text-[15px]">Paid level. Joining opens through checkout in Plans and Billing.</p>
              : <OneTap what="join" hidden={{ tier: t.id }} label="Join" />}
          </li>
        ))}
      </ul>
    </section>
  );
}
