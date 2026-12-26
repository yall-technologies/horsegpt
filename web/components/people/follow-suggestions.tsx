import Link from "next/link";
import { FollowButton } from "@/components/profiles/follow-button";
import { FollowMemberButton } from "@/components/social/toggle-forms";
import type { Suggestion } from "@/lib/data/follow-suggestions";
import { suggestionReason } from "@/lib/follow-reason";
import { initials } from "@/lib/social-core";
import { Avatar } from "@core/ui";

/** Who to follow, each with the reason and a Follow button. */
export function FollowSuggestions({ list, back }: { list: Suggestion[]; back: string }) {
  return (
    <section aria-labelledby="h-suggested">
      <h2 id="h-suggested" className="mb-2 text-[17px]">People and pages you may know</h2>
      <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
        {list.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <Link href={s.href} className="flex min-h-12 min-w-0 flex-1 basis-[200px] items-center gap-3 text-ink no-underline">
              <Avatar initials={initials(s.name)} size={44} />
              <span className="grid min-w-0 flex-1">
                <span className="truncate font-semibold">{s.name}</span>
                <span className="text-[14.5px] text-muted">{suggestionReason(s)}</span>
              </span>
            </Link>
            {s.kind === "member"
              ? <FollowMemberButton userId={s.id} following={false} name={s.name} back={back} />
              : <FollowButton profileId={s.id} label={s.name} following={false} short />}
          </li>
        ))}
      </ul>
    </section>
  );
}
