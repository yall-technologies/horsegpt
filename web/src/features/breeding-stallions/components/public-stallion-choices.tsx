import Link from "next/link";
import { stallionHref } from "@/lib/incentives";
import { Icon } from "@core/ui/icons";
import type { FoundStallion } from "../services/find-stallions";

/** Two members' stallions share a name: the reader says which one. */
export function PublicStallionChoices({ name, members }: { name: string; members: FoundStallion[] }) {
  return (
    <section aria-labelledby="which-h" className="grid gap-2">
      <h2 id="which-h">Which one do you mean?</h2>
      <p className="text-[15px] text-muted">More than one stallion standing with a member has this name.</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {members.map((m) => (
          <li key={m.animal_id} className="min-w-0">
            <Link href={`${stallionHref(name)}?id=${m.animal_id}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold long-text">{m.name}</span>
                <span className="block text-[15px] text-muted long-text">{[m.color, m.breed, m.foal_year ? `foaled ${m.foal_year}` : null, m.station_name, m.state].filter(Boolean).join(", ") || "No other details listed"}</span>
              </span>
              <Icon name="chevronRight" className="shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
