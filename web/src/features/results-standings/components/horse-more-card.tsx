import Link from "next/link";
import { Card } from "@core/ui/card";
import type { HorseMore } from "../domain/published-types";

// Pedigree and papers for one horse: the pedigree link (matched by unique name) first, then what its results rows list.
export function HorseMoreCard({ more }: { more: HorseMore | null }) {
  const p = more?.pedigree ?? null;
  const r = more?.records ?? null;
  const sire = p?.sire ?? r?.sire ?? null;
  const rows = ([
    ["Sire", sire], ["Dam", p?.dam ?? r?.dam], ["Dam's sire", p?.dam_sire ?? r?.dam_sire], ["Breed", p?.breed],
    ["Foaled", p?.foal_year ? String(p.foal_year) : null], ["Registration no.", r?.reg_no], ["Owner", r?.owner], ["Breeder", r?.breeder],
  ] as [string, string | null | undefined][]).filter((x): x is [string, string] => !!x[1]);
  if (!rows.length) return null;
  return (
    <Card className="grid gap-2">
      <h2 className="text-[19px]">Pedigree and papers</h2>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-wrap gap-x-2"><dt className="text-muted">{k}:</dt>
            <dd className="font-semibold long-text">{k === "Sire" ? <Link href={`/sires/${encodeURIComponent(v)}`} className="underline">{v}</Link> : v}</dd></div>
        ))}
      </dl>
      {p?.match_method && <p className="text-[14px] text-muted">Pedigree matched to this horse by name ({p.match_method}).</p>}
    </Card>
  );
}
