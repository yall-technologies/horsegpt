"use client";
import { usePathname, useRouter } from "next/navigation";
import type { KeyboardEvent } from "react";
import { useT } from "@core/i18n/client";
import { cx } from "@core/ui/cx";
import { OVERVIEW_TAB } from "../domain/roadmap-view";

export function RoadmapTablist({ phases, current }: { phases: string[]; current: string }) {
  const t = useT();
  const router = useRouter();
  const path = usePathname();
  const tabs = [OVERVIEW_TAB, ...phases];

  function hrefFor(tab: string): string {
    return tab === OVERVIEW_TAB ? path : `${path}?tab=${encodeURIComponent(tab)}`;
  }

  function go(tab: string) {
    router.push(hrefFor(tab));
  }

  function onKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = tabs.length - 1;
    let next = index;
    if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else return;
    event.preventDefault();
    const tab = tabs[next];
    if (tab) go(tab);
  }

  return (
    <div role="tablist" aria-label={t("roadmap.tabs")} className="-mx-1 mb-5 max-w-full overflow-x-auto border-b border-line">
      <div className="flex min-w-max gap-1 px-1">
        {tabs.map((tab, index) => {
          const selected = tab === current;
          const label = tab === OVERVIEW_TAB ? t("roadmap.overview") : t("roadmap.phaseTab", { phase: tab });
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`roadmap-tab-${tab}`}
              aria-selected={selected}
              aria-controls={`roadmap-panel-${tab}`}
              tabIndex={selected ? 0 : -1}
              className={cx(
                "-mb-px inline-flex min-h-12 items-center border-b-2 px-3.5 font-semibold",
                selected ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink",
              )}
              onClick={() => go(tab)}
              onKeyDown={(event) => onKey(event, index)}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
