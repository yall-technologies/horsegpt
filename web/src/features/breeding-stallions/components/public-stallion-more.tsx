import Link from "next/link";
import { EntityLinkCard } from "@/components/entities/bits";
import type { StallionPage } from "@/lib/data/stallions";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";

export function PublicStallionMore({ s }: { s: StallionPage }) {
  const m = s.members.length > 0;
  return (
    <section aria-labelledby="more-h" className="grid gap-2">
      <h2 id="more-h">More about him</h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        <li className="empty:hidden"><EntityLinkCard name={s.name} kind="horse" /></li>
        <li><Link href={s.sireKey ? `/sires/${encodeURIComponent(s.sireKey)}` : `/sires?q=${encodeURIComponent(s.name)}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 text-ink no-underline hover:bg-side hover:text-ink">
          <Icon name="ribbon" className="text-teal" /><span className="flex-1 font-semibold">Offspring results (sire page)</span><Icon name="chevronRight" className="text-muted" /></Link></li>
        <li><Link href={`/horses?q=${encodeURIComponent(s.name)}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 text-ink no-underline hover:bg-side hover:text-ink">
          <Icon name="horse" className="text-teal" /><span className="flex-1 font-semibold">Pedigree and registry record</span><Icon name="chevronRight" className="text-muted" /></Link></li>
      </ul>
      {!m && <p className="text-[15px] text-muted"><Badge>Not standing with a member</Badge> A breeding request saves the stallion by name on your breeding record; contact his station yourself.</p>}
    </section>
  );
}
