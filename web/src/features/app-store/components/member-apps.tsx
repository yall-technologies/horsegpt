import Link from "next/link";
import { movedTo } from "@core/config/moved-screens";
import { iconNamed } from "../config/looks";
import { memberPageApps } from "../services/member-page-apps";
import { AppIcon } from "./app-icon";

/** "Apps I use" on a member's page: only the ones they chose to show. Nothing at all when they chose none. */
export async function MemberApps({ userId }: { userId: string }) {
  const { rows } = await memberPageApps(userId);
  if (!rows.length) return null;
  return (
    <section className="grid gap-2" aria-labelledby="member-apps-h">
      <h2 id="member-apps-h">Apps they use</h2>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {rows.map((a) => (
          <li key={a.app_key}>
            <Link href={movedTo(a.home_path) ?? a.home_path} className="flex min-h-14 items-center gap-3 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-soft hover:text-ink">
              <AppIcon icon={iconNamed(a.icon)} tone={a.tone} />
              <span className="long-text min-w-0"><span className="block font-semibold">{a.name}</span><span className="block text-[14px] text-muted">{a.tagline}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
