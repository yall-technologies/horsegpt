import Link from "next/link";
import { Badge } from "@core/ui/badge";
import type { Renewal } from "../domain/renewal";
import type { Brand } from "../domain/types";
import { BrandMark } from "./brand-mark";

/** One brand on the list, opening its page. */
export function BrandCard({ brand: b, renewal }: { brand: Brand; renewal: Renewal | null }) {
  return (
    <Link href={`/brands/${b.id}`} className="flex h-full items-start gap-3 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
      {b.drawing && <BrandMark drawing={b.drawing} className="h-16 w-16 shrink-0" />}
      <span className="grid min-w-0 gap-1">
        <span className="font-bold long-text">{b.brand_label}</span>
        {b.reads_as && <span className="long-text">{b.reads_as}</span>}
        <span className="text-[15px] text-muted long-text">{[b.sits_on, b.species, b.state && `Registered in ${b.state}`, b.reg_number].filter(Boolean).join(" · ") || "No details written down yet"}</span>
        {renewal && <span><Badge tone={renewal.late ? "danger" : renewal.soon ? "warn" : "neutral"}>{renewal.words}</Badge></span>}
      </span>
    </Link>
  );
}
