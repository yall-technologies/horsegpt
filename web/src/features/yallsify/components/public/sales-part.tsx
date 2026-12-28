import Link from "next/link";
import { Card } from "@core/ui/card";
import { priceLabel } from "@/lib/market/core";
import type { PublicSale } from "../../domain/public-site";
import { Section } from "./section";

const facts = (s: PublicSale): string => [s.foal_year && `Foaled ${s.foal_year}`, s.breed, s.sex, [s.city, s.state].filter(Boolean).join(", ")].filter(Boolean).join(". ");

export const SalesPart = ({ sales, member }: { sales: PublicSale[] | null; member: boolean }) => !sales?.length ? null : (
  <Section id="sales" title="For sale">
    <ul className="grid gap-3">
      {sales.map((s) => (
        <li key={s.id}>
          <Card className="grid gap-1">
            <h3 className="long-text">{s.title}</h3>
            <p className="font-bold">{priceLabel(s.price_cents, s.price_mode, s.kind)}</p>
            {facts(s) && <p className="text-[14.5px] text-muted long-text">{facts(s)}</p>}
            {s.words && <p className="whitespace-pre-wrap long-text">{s.words}</p>}
            {member && <Link href={`/market/${s.id}`} className="inline-flex min-h-12 items-center justify-self-start long-text">See the full ad for {s.title}</Link>}
          </Card>
        </li>
      ))}
    </ul>
  </Section>
);
