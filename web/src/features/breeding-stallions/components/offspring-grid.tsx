import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { ErrorState } from "@core/ui/error-state";
import { Photo } from "@core/ui/photo";
import type { Offspring } from "../services/load-offspring";
import { OffspringChoice } from "./offspring-choice";
import type { ParentWords } from "./offspring-words";

type Props = { parentId: string; rows: Offspring[]; failed: boolean; keeper: boolean; photos: Map<string, string>; words: ParentWords };

export function OffspringGrid(p: Props) {
  if (p.failed) return <ErrorState title={`${p.words.He} offspring can't be read right now`} body="Try again in a minute." />;
  const listed = p.rows.filter((o) => o.state !== "suggested");
  const suggested = p.rows.filter((o) => o.state === "suggested");
  return (
    <>
      {!listed.length ? (
        <p className="rounded-[14px] border border-line bg-card px-4 py-3 text-muted">No offspring shown yet. A foal shows here once its record names {p.words.them} as a parent and is tied to this page. Add your foal under <Link href="/horses" className="underline">My horses</Link>.</p>
      ) : <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 lg:grid-cols-3">{listed.map((o) => <OffspringCard key={o.animal_id} o={o} {...p} />)}</ul>}
      {p.keeper && suggested.length > 0 && (
        <div className="grid gap-2">
          <h3 className="text-[17px]">Waiting for your answer</h3>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 lg:grid-cols-3">{suggested.map((o) => <OffspringCard key={o.animal_id} o={o} {...p} />)}</ul>
        </div>
      )}
    </>
  );
}

function OffspringCard({ o, parentId, keeper, photos, words }: Props & { o: Offspring }) {
  const other = words.side === "dam" ? o.sire : o.dam;
  const url = o.photo ? photos.get(o.photo) : undefined;
  return (
    <li className="grid min-w-0 content-start gap-2 rounded-[14px] border border-line bg-card p-3">
      <Link href={`/horses/a-${o.animal_id}`} className="flex min-h-16 items-start gap-3 text-ink no-underline hover:underline">
        <Photo src={url} alt="" className="h-16 w-16 shrink-0 rounded-[10px] object-cover" />
        <span className="grid min-w-0 gap-0.5">
          <span className="font-semibold long-text">{o.name}</span>
          <span className="text-[15px] text-muted long-text">{[o.foal_year ? `Foaled ${o.foal_year}` : null, other ? `${words.other}: ${other}` : null].filter(Boolean).join(" · ")}</span>
        </span>
      </Link>
      <p className="flex flex-wrap gap-1.5 empty:hidden">
        {o.for_sale && <Badge tone="teal">For sale</Badge>}
        {o.state === "hidden" && <Badge tone="warn">Hidden from this page</Badge>}
        {o.programs.filter(Boolean).map((name) => <Badge key={name}>{name}</Badge>)}
      </p>
      {keeper && o.state === "suggested" && (
        <>
          <p className="text-[15px]">Names {words.them} as {words.side} but isn&apos;t tied. Is this {words.their} foal?</p>
          <div className="flex flex-wrap items-start gap-2">
            <OffspringChoice parent={parentId} foal={o.animal_id} choice="shown" label="Yes" />
            <OffspringChoice parent={parentId} foal={o.animal_id} choice="hidden" label="No" />
          </div>
        </>
      )}
      {keeper && o.state === "shown" && <OffspringChoice parent={parentId} foal={o.animal_id} choice="hidden" label="Hide" />}
      {keeper && o.state === "hidden" && <OffspringChoice parent={parentId} foal={o.animal_id} choice="shown" label="Show" />}
    </li>
  );
}
