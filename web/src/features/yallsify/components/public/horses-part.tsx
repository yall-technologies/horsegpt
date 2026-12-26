import { Card } from "@core/ui/card";
import type { PublicHorse } from "../../domain/public-site";
import { Section } from "./section";

const facts = (h: PublicHorse): string => [h.foal_year && `Foaled ${h.foal_year}`, h.color, h.breed, h.sex].filter(Boolean).join(", ");
const bred = (h: PublicHorse): string => [h.sire && `Sire: ${h.sire}`, h.dam && `Dam: ${h.dam}`].filter(Boolean).join(". ");

export const HorsesPart = ({ horses }: { horses: PublicHorse[] | null }) => !horses?.length ? null : (
  <Section id="horses" title="Our horses">
    <ul className="grid gap-3 sm:grid-cols-2">
      {horses.map((h, i) => (
        <li key={i}><Card className="grid h-full content-start gap-1"><h3 className="long-text">{h.name}</h3>{facts(h) && <p className="long-text">{facts(h)}</p>}{bred(h) && <p className="text-[14.5px] text-muted long-text">{bred(h)}</p>}</Card></li>
      ))}
    </ul>
  </Section>
);
