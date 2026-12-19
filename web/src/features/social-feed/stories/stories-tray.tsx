import Link from "next/link";
import { Avatar, initialsOf } from "@core/ui";
import { socialSwitch } from "../config/switches";
import { tray } from "./story-data";

// Top of the feed: people with stories now, unseen first, plus Your story.
export async function StoriesTray({ limit }: { limit: number }) {
  if (!(await socialSwitch("social_stories"))) return null;
  const t = await tray(limit);
  return (
    <nav aria-label="Stories" className="mb-3 flex gap-3 overflow-x-auto pb-1">
      <Link href="/stories/new" className="grid w-[72px] shrink-0 justify-items-center gap-1 text-center text-[13px] no-underline">
        <span className="grid size-14 place-items-center rounded-full border-2 border-dashed border-line text-[22px]" aria-hidden="true">+</span>Your story
      </Link>
      {t.rows.map((r) => (
        <Link key={r.owner_id} href={`/stories/${r.owner_id}`} className="grid w-[72px] shrink-0 justify-items-center gap-1 text-center text-[13px] no-underline">
          <span className={r.unseen > 0 ? "rounded-full p-0.5 ring-2 ring-teal" : "rounded-full p-0.5 ring-2 ring-line"}><Avatar initials={initialsOf(r.name ?? "Member")} size={52} /></span>
          <span className="w-full truncate">{r.name ?? "Member"}</span>
        </Link>
      ))}
    </nav>
  );
}
