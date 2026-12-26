import type { T } from "@core/i18n/index";
import type { Loaded } from "@core/data/safe";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { longDate } from "@/lib/care-dates";
import type { MissingPaper } from "../../domain/library";

const addHref = (m: MissingPaper) => (m.kind === "coggins" ? `/health/coggins?horse=${m.animal_id}` : `/horses/a-${m.animal_id}?tab=files`);

/** The papers each horse should have and doesn't, or that ran out. */
export function MissingList({ missing, hasHorses, t }: { missing: Loaded<MissingPaper>; hasHorses: boolean; t: T }) {
  if (!hasHorses) return <EmptyState icon="horse" title={t("papers.noHorses")} body={t("papers.noHorsesBody")} action={{ label: t("papers.addHorse"), href: "/horses" }} />;
  if (!missing.rows.length) return <EmptyState icon="check" title={t("papers.nothingMissing")} body={t("papers.nothingMissingBody")} />;
  const horses = Map.groupBy(missing.rows, (m) => m.animal_id);
  return (
    <ul className="grid gap-3">
      {[...horses.values()].map((list) => (
        <li key={list[0]!.animal_id} className="rounded-[14px] border border-line bg-card p-4">
          <h2 className="text-[17px]">{list[0]!.animal_name}</h2>
          <ul className="divide-y divide-line">
            {list.map((m) => (
              <li key={m.kind} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0">{m.kind_label}: <span className="text-muted">{m.ended_on ? t("papers.ranOut", { date: longDate(m.ended_on) }) : t("papers.noneYet")}</span></span>
                <ButtonLink href={addHref(m)} size="sm" icon="plus" aria-label={t("papers.addFor", { kind: m.kind_label, horse: m.animal_name })}>{t("papers.addIt")}</ButtonLink>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
