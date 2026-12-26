import Link from "next/link";
import { Badge, Icon } from "@core/ui";
import { ICON } from "../../config/ui";
import type { MyPage } from "../../domain/types";

/** The pages this member owns: their replies, away message and updates. */
export function MyPages({ pages }: { pages: MyPage[] }) {
  return (
    <section aria-labelledby="my-pages" className="grid gap-2">
      <h2 id="my-pages" className="text-[19px]">Your pages</h2>
      <ul className="grid gap-2">
        {pages.map((p) => (
          <li key={p.id}>
            <Link href={`/messages/pages/${p.id}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-2 text-ink no-underline hover:bg-soft">
              <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
              {p.waiting > 0 ? <Badge tone="teal">{p.waiting} waiting</Badge> : null}
              <span className="hidden text-[14px] text-muted sm:inline">Replies and updates</span><Icon name="chevronRight" size={ICON.normal} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
