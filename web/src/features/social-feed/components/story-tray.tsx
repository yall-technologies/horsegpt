import Link from "next/link";
import { initials } from "@/lib/social-core";
import { Avatar } from "@core/ui/avatar";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { storyTray } from "../data/stories";

const ITEM = "grid w-[76px] justify-items-center gap-1 text-center text-[13.5px] font-semibold text-ink no-underline hover:text-ink";

/** The row of stories on top of the feed: mine first, then who I follow, new ones with a strong ring. */
export async function StoryTray() {
  const { rows } = await storyTray();
  return (
    <nav aria-label="Stories" className="-mx-1 overflow-x-auto pb-1">
      <ul className="flex min-w-max gap-2 px-1">
        <li>
          <Link href="/feed/new?as=story" className={ITEM}>
            <span className="grid h-[60px] w-[60px] place-items-center rounded-full border-[1.5px] border-dashed border-ink bg-card"><Icon name="plus" size={24} /></span>Add story
          </Link>
        </li>
        {rows.map((s) => (
          <li key={s.owner}>
            <Link href={`/feed/stories/${s.owner}`} className={ITEM} aria-label={`${s.mine ? "My story" : `${s.name}'s story`}${s.unseen ? `, ${s.unseen} new` : ""}`}>
              <span className={cx("grid place-items-center rounded-full border-[3px] p-[3px]", s.unseen ? "border-teal" : "border-line")}><Avatar initials={initials(s.name)} size={48} /></span>
              <span className="w-full truncate">{s.mine ? "My story" : s.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
