import Link from "next/link";
import { readLiveFlag } from "@core/policy/live-flag";
import { Icon } from "@core/ui";
import { barnView, type Asked } from "../data/barn";
import { BARN_SCREENS } from "../domain/screens";
import { BarnFrame } from "./barn-frame";
import { Part } from "./panel";
import { TodayLine } from "./today-line";

/** Every barn screen this person can open, in groups. A part that is switched off, or isn't theirs, isn't listed. */
export async function ToolsPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  const open = await Promise.all(BARN_SCREENS.map(async (s) => Boolean(s.group) && (!s.need || s.need === "any" || view.can[s.need]) && (!s.flag || (await readLiveFlag(s.flag)))));
  const list = BARN_SCREENS.filter((_, i) => open[i]);
  return (
    <BarnFrame view={view} screen="tools">
      <div className="grid gap-6">
        {view.barn && view.can.team && <TodayLine barn={view.barn.barn_id} today={view.today} />}
        {[...new Set(list.map((s) => s.group))].map((group) => (
          <Part key={group} title={group}>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {list.filter((s) => s.group === group).map((s) => (
                <li key={s.key}>
                  <Link href={s.href} className="flex h-full min-h-16 items-center gap-3 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-soft hover:text-ink">
                    <Icon name={s.icon} size={24} className="shrink-0 text-teal" />
                    <span className="min-w-0"><span className="block font-semibold">{s.label}</span><span className="block text-[15px] text-muted">{s.about}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </Part>
        ))}
      </div>
    </BarnFrame>
  );
}
