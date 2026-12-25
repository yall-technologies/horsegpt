import Link from "next/link";
import type { ReactNode } from "react";
import { entityForName, type EntityHit } from "@/lib/data/entities";
import { entityHref, roleLabel, sexLabel } from "@/lib/entity-core";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import { RunCountText } from "@/components/entities/run-count";
import { usd } from "@/components/results/format";

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <p><Link href={href} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />{children}</Link></p>;
}

export const UnclaimedBadge = () => <Badge tone="warn">Unclaimed</Badge>;

export function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-[14px] border border-line bg-card px-4 py-3">
      <p className="text-[14.5px] font-semibold text-muted">{label}</p>
      <p className="text-[22px] font-bold num">{value}</p>
      {note && <p className="text-[13.5px] text-muted">{note}</p>}
    </div>
  );
}

export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section aria-labelledby={id} className="grid gap-2"><h2 id={id}>{title}</h2>{children}</section>;
}
export const Note = ({ children }: { children: ReactNode }) => <p className="rounded-[14px] border border-line bg-card px-4 py-3 text-muted">{children}</p>;

/** One row of a list of horses or people. */
export function EntityRow({ hit }: { hit: EntityHit }) {
  const label = hit.kind === "person" ? "Person" : hit.kind === "stallion" ? "Stallion" : hit.kind === "mare" ? "Mare" : "Horse";
  return (
    <li>
      <Link href={entityHref(hit.kind, hit.slug)} className="flex min-h-16 items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-side md:px-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border border-line bg-side text-teal"><Icon name={hit.kind === "person" ? "user" : "horse"} size={20} /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold underline long-text">{hit.name}</span>
          <span className="block text-[14.5px] text-muted">{[label, hit.detail].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-bold num">{hit.money ? usd(hit.money) : <span className="text-[14.5px] font-normal text-muted">No money listed</span>}</span>
          <span className="block text-[14px] text-muted num"><RunCountText results={hit.results} both={hit.both} /></span>
        </span>
        <Icon name="chevronRight" size={18} className="text-muted" />
      </Link>
    </li>
  );
}

/** A name with its own page when we have exactly one (a link), else plain text. */
export function NameLink({ name, slug, kind = "horse" }: { name: string | null; slug?: string | null; kind?: string }) {
  if (!name) return <span className="text-muted">Not listed</span>;
  return slug ? <Link href={entityHref(kind, slug)} className="font-semibold underline long-text">{name}</Link> : <span className="long-text">{name}</span>;
}

/** On the older results and stallion pages: a link to our horse or person page when the exact name matches one. */
export async function EntityLinkCard({ name, kind }: { name: string; kind: "horse" | "person" }) {
  const hit = await entityForName(name, kind);
  if (!hit) return null;
  return (
    <Link href={entityHref(hit.kind, hit.slug)} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 text-ink no-underline hover:bg-side hover:text-ink">
      <Icon name={kind === "person" ? "user" : "horse"} className="text-teal" />
      <span className="min-w-0 flex-1 font-semibold">{kind === "person" ? "Person page" : hit.kind === "stallion" ? "Stallion page, pedigree and offspring" : "Horse page, pedigree and offspring"}</span>
      <Icon name="chevronRight" className="text-muted" />
    </Link>
  );
}

export { roleLabel, sexLabel };
