import Link from "next/link";
import { Badge, EmptyState, EntityChip } from "@core/ui";
import { noteEmptySearch } from "@core/data/note-empty-search";
import { LoadFailed } from "@/components/social/states";
import { findPages } from "../data/pages";
import { homeOf, sortText } from "../domain/pages";
import { ClaimInviteButton } from "./claim-invite-button";

/** Anybody's page by name or town. One nobody has claimed can be sent to the person it belongs to. */
export async function FoundPages({ q }: { q: string }) {
  const { rows, state } = await findPages(q);
  if (state === "error") return <LoadFailed what="those pages" href={`/pages?q=${encodeURIComponent(q)}`} />;
  if (rows.length === 0 && state === "ok") await noteEmptySearch("directory", q);
  if (rows.length === 0) return <EmptyState icon="search" title="No page by that name" body="Try part of the name, or the town. Only pages you're allowed to see are found." />;
  return (
    <ul className="grid gap-2" aria-label="Pages found">
      {rows.map((r) => (
        <li key={r.kind + r.id} className="grid gap-1 rounded-[16px] border border-line bg-card p-3.5">
          <Link href={homeOf(r.kind, r.ref)} className="inline-flex min-h-12 items-center font-semibold long-text">{r.name}</Link>
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{sortText(r.sort_of)}</Badge>
            <EntityChip role={r.kind === "horse" ? "Horse" : "Producer"} label={[sortText(r.sort_of), r.place].filter(Boolean).join(" · ")} claimed={r.claimed} />
            {!r.claimed && <Badge tone="warn">Not claimed yet</Badge>}
          </div>
          {!r.claimed && r.thing && <ClaimInviteButton entity={r.thing} />}
        </li>
      ))}
    </ul>
  );
}
