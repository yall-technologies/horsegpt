"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@core/ui/icons";
import { pathIsOff } from "@core/switches/app-paths";
import { useShell } from "@core/ui/shell-context";
import { cx } from "@core/ui/cx";
import { RecordPicker, type PickRow } from "@core/ui";
import {
  CATEGORY_ORDER,
  iconForApp,
  tileToneForBg,
  usePinnedApps,
} from "../config/pinned-apps";

const SEARCH_ICON_SIZE = 18;
const TILE_ICON_SIZE = 22;
const PIN_ICON_SIZE = 16;

export type AppPickerRow = PickRow & {
  href?: string;
  tagline?: string;
  category?: string;
  iconBgHex?: string;
};

// Interactive Apple App Store-style picker for /apps:
// instant search filter, Pinned Favorites row, 1-tap navigation on tile click, and 1-tap pin toggle.
export function AppsPicker({ rows: every }: { rows: AppPickerRow[] }) {
  const { offApps } = useShell();
  const rows = useMemo(() => every.filter((r) => !r.href || !pathIsOff(r.href, offApps)), [every, offApps]);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const { pinnedIds, isPinned, togglePin } = usePinnedApps();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.label.toLowerCase().includes(q) ||
        (r.tagline ?? "").toLowerCase().includes(q) ||
        (r.category ?? "").toLowerCase().includes(q)
    );
  }, [query, rows]);

  const pinnedRows = useMemo(() => {
    const byId = new Map(rows.map((r) => [r.id, r]));
    return pinnedIds.map((id) => byId.get(id)).filter((r): r is AppPickerRow => Boolean(r));
  }, [pinnedIds, rows]);

  const grouped = useMemo(() => {
    const map = new Map<string, AppPickerRow[]>();
    for (const row of filtered) {
      const cat = row.category || "Tools";
      const list = map.get(cat) ?? [];
      list.push(row);
      map.set(cat, list);
    }
    const ordered: Array<{ category: string; items: AppPickerRow[] }> = [];
    for (const cat of CATEGORY_ORDER) {
      const items = map.get(cat);
      if (items && items.length > 0) ordered.push({ category: cat, items });
    }
    for (const [cat, items] of map.entries()) {
      if (!CATEGORY_ORDER.includes(cat) && items.length > 0) {
        ordered.push({ category: cat, items });
      }
    }
    return ordered;
  }, [filtered]);

  const handleOpen = (row: AppPickerRow) => {
    if (row.href) {
      router.push(row.href);
      return;
    }
    togglePin(row.id);
  };

  const isSearching = query.trim().length > 0;

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex h-12 items-center gap-2.5 rounded-full border border-control-line/40 bg-soft px-4 focus-within:border-teal focus-within:bg-main">
        <Icon name="search" size={SEARCH_ICON_SIZE} className="text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter apps..."
          aria-label="Filter apps"
          className="min-w-0 flex-1 bg-transparent text-[15px] text-ink placeholder:text-muted focus:outline-none"
        />
        {isSearching && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear filter"
            className="grid h-7 w-7 place-items-center rounded-full text-muted hover:bg-line hover:text-ink"
          >
            <Icon name="close" size={PIN_ICON_SIZE} />
          </button>
        )}
      </div>

      {!isSearching && pinnedRows.length > 0 && (
        <section aria-label="Pinned Favorites">
          <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
            Pinned Favorites
          </h2>
          <div className="flex gap-3 overflow-x-auto pb-1" data-no-swipe>
            {pinnedRows.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => handleOpen(row)}
                className="flex w-[84px] shrink-0 flex-col items-center gap-1.5 rounded-[16px] p-2 text-center transition-transform active:scale-95 hover:bg-soft"
              >
                <span
                  className={cx(
                    "grid h-12 w-12 place-items-center rounded-[14px] border shadow-xs",
                    tileToneForBg(row.iconBgHex ?? "#0B6E66")
                  )}
                >
                  <Icon name={iconForApp(row.id)} size={TILE_ICON_SIZE} />
                </span>
                <span className="w-full truncate text-[12.5px] font-semibold text-ink">
                  {row.label}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {grouped.length === 0 ? (
        <p className="py-8 text-center text-[15px] text-muted">
          No apps match &ldquo;{query.trim()}&rdquo;.
        </p>
      ) : (
        grouped.map((group) => (
          <section key={group.category} aria-label={group.category}>
            <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
              {group.category}
            </h2>
            <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {group.items.map((row) => {
                const pinned = isPinned(row.id);
                return (
                  <li
                    key={row.id}
                    className="flex items-center gap-3 rounded-[16px] border border-line bg-card p-3 transition-colors hover:bg-soft/60"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpen(row)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={cx(
                          "grid h-11 w-11 shrink-0 place-items-center rounded-[13px] border",
                          tileToneForBg(row.iconBgHex ?? "#0B6E66")
                        )}
                      >
                        <Icon name={iconForApp(row.id)} size={TILE_ICON_SIZE} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold text-ink">
                          {row.label}
                        </span>
                        {row.tagline && (
                          <span className="block truncate text-[13px] text-muted">
                            {row.tagline}
                          </span>
                        )}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePin(row.id)}
                      aria-label={pinned ? `Unpin ${row.label}` : `Pin ${row.label}`}
                      aria-pressed={pinned}
                      className={cx(
                        "grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors",
                        pinned
                          ? "bg-gold-soft text-gold-ink hover:bg-gold-line"
                          : "text-muted hover:bg-soft hover:text-ink"
                      )}
                    >
                      <Icon
                        name="star"
                        size={PIN_ICON_SIZE}
                        fill={pinned ? "currentColor" : "none"}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
      <details className="rounded-[12px] border border-line bg-card p-3">
        <summary className="cursor-pointer font-semibold text-ink">Quick jump list</summary>
        <div className="mt-2">
          <RecordPicker rows={rows} onPick={(id) => { const hit = rows.find((r) => r.id === id); if (hit?.href) router.push(hit.href); }} />
        </div>
      </details>
    </div>
  );
}
