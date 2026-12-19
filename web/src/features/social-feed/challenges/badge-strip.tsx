import { Icon, type IconName } from "@core/ui";
import { socialSwitch } from "../config/switches";
import { badgesOf, clubTotals } from "./challenge-data";
import { Tap } from "./challenge-forms";

const ICONS = new Set<string>(["ribbon", "trophy", "flag", "heart", "sun", "horse"]);

// Badges on a member page (Public; the member can hide any of theirs).
export async function BadgeStrip({ member, self }: { member: string; self: boolean }) {
  if (!(await socialSwitch("social_challenges"))) return null;
  const list = await badgesOf(member);
  if (!list.rows.length) return null;
  return (
    <section className="grid gap-2" aria-labelledby="badges-h"><h2 id="badges-h">Badges</h2>
      <ul className="flex flex-wrap gap-2">{list.rows.map((b) => (
        <li key={b.badge_id} className="flex items-center gap-2 rounded-full border border-line px-3 py-1.5">
          <Icon name={(ICONS.has(b.badges?.icon ?? "") ? b.badges?.icon : "ribbon") as IconName} size={18} className="text-gold-ink" />
          <span className="font-semibold">{b.badges?.name ?? "Badge"}</span>{!b.shown && <span className="text-muted">· hidden</span>}
          {self && <Tap what="badge" hidden={{ badge: b.badge_id, shown: b.shown ? "0" : "1" }} label={b.shown ? "Hide" : "Show"} />}
        </li>
      ))}</ul>
    </section>
  );
}

// A group's month on its page: posts, members' check-ins and challenge days.
export async function ClubTotalsLine({ group }: { group: string }) {
  if (!(await socialSwitch("social_challenges"))) return null;
  const t = (await clubTotals(group)).rows[0];
  if (!t || t.posts + t.checkins + t.challenge_days === 0) return null;
  return <p className="text-[15px] text-muted">This month: <span className="num">{t.posts}</span> posts · <span className="num">{t.checkins}</span> check-ins · <span className="num">{t.challenge_days}</span> challenge days</p>;
}
