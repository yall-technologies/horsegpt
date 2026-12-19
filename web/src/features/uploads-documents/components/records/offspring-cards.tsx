import type { HorseRecordData } from "../../domain/extract-core";
import { dollars } from "../../domain/extract-core";
import { SectionCard } from "./section-card";

// Foals through the sire and half siblings through the dam.
export function OffspringCards({ record }: { record: HorseRecordData }) {
  if (!record.offspring.length) return null;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {record.offspring.map((o) => (
        <SectionCard key={o.title} title={o.title} sources={[o.source]}>
          {o.note && <p className="-mt-1 mb-2 text-[15px] text-muted">{o.note}</p>}
          <ul className="divide-y divide-line">
            {o.items.map((i) => (
              <li key={i.name} className="flex gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold long-text">{i.name}</p>
                  {i.detail && <p className="text-[14.5px] text-muted">{i.detail}</p>}
                </div>
                {i.money != null && <span className="shrink-0 font-semibold num">{dollars(i.money)}</span>}
              </li>
            ))}
          </ul>
        </SectionCard>
      ))}
    </div>
  );
}
