"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { pathIsOff } from "@core/switches/app-paths";
import { useShell } from "@core/ui/shell-context";
import {
  CATEGORY_ORDER,
  getStoreApps,
  usePinnedApps,
  type DockAppItem,
} from "../config/pinned-apps";

const SEARCH_ICON_SIZE = 18;
const CLOSE_ICON_SIZE = 20;
const TILE_ICON_SIZE = 22;
const PIN_ICON_SIZE = 16;

// Apple App Store-style slide-up Apps Dock Drawer:
// instant filter search bar, Pinned Favorites row, and clean category-grouped icon tiles.
export function AppsDockSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const { pinnedIds, isPinned, togglePin } = usePinnedApps();

  const { offApps } = useShell();
  const allApps = useMemo(() => getStoreApps().filter((a) => !pathIsOff(a.href, offApps)), [offApps]);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>("[data-dock-focus]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allApps;
    return allApps.filter(
      (app) =>
        app.name.toLowerCase().includes(q) ||
        app.subtitle.toLowerCase().includes(q) ||
        app.category.toLowerCase().includes(q)
    );
  }, [allApps, query]);

  const pinnedApps = useMemo(() => {
    const byId = new Map(allApps.map((a) => [a.id, a]));
    return pinnedIds.map((id) => byId.get(id)).filter((a): a is DockAppItem => Boolean(a));
  }, [allApps, pinnedIds]);

  const grouped = useMemo(() => {
    const map = new Map<string, DockAppItem[]>();
    for (const app of filtered) {
      const list = map.get(app.category) ?? [];
      list.push(app);
      map.set(app.category, list);
    }
    const ordered: Array<{ category: string; items: DockAppItem[] }> = [];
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

  if (!open) return null;

  const isSearching = query.trim().length > 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div
        className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Apps"
        className="relative flex max-h-[86dvh] w-full flex-col rounded-t-[24px] border-t border-line bg-main shadow-[var(--shadow-pop)] md:mx-auto md:mb-6 md:max-w-[680px] md:rounded-[24px] md:border"
      >
        <div className="flex flex-col items-center pt-2.5 pb-2">
          <span aria-hidden="true" className="h-1 w-10 rounded-full bg-line-strong" />
        </div>

        <div className="flex items-center justify-between gap-3 px-5 pb-3">
          <div>
            <h2 className="text-[20px] font-bold tracking-[-0.02em] text-ink">Apps</h2>
            <p className="text-[13px] text-muted">Open any tool or star favorites to pin</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/apps"
              onClick={onClose}
              className="rounded-full border border-line bg-soft px-3 py-1.5 text-[13px] font-semibold text-ink no-underline hover:bg-line"
            >
              All apps
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close apps"
              className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink"
            >
              <Icon name="close" size={CLOSE_ICON_SIZE} />
            </button>
          </div>
        </div>

        <div className="border-b border-line px-5 pb-3.5">
          <div className="flex h-11 items-center gap-2 rounded-full border border-control-line/40 bg-soft px-3.5 focus-within:border-teal focus-within:bg-main">
            <Icon name="search" size={SEARCH_ICON_SIZE} className="text-muted" />
            <input
              type="search"
              data-dock-focus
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
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {!isSearching && pinnedApps.length > 0 && (
            <section aria-label="Pinned Favorites" className="mb-6">
              <h3 className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
                Pinned Favorites
              </h3>
              <div className="flex gap-3 overflow-x-auto pb-1" data-no-swipe>
                {pinnedApps.map((app) => (
                  <Link
                    key={app.id}
                    href={app.href}
                    onClick={onClose}
                    className="flex w-[76px] shrink-0 flex-col items-center gap-1.5 rounded-[14px] p-1.5 text-center no-underline transition-transform active:scale-95 hover:bg-soft"
                  >
                    <span className={cx("grid h-12 w-12 place-items-center rounded-[14px] border shadow-xs", app.tileTone)}>
                      <Icon name={app.icon} size={TILE_ICON_SIZE} />
                    </span>
                    <span className="w-full truncate text-[12px] font-semibold text-ink">
                      {app.name}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {grouped.length === 0 ? (
            <p className="py-10 text-center text-[15px] text-muted">
              No apps match &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <div className="grid gap-6">
              {grouped.map((group) => (
                <section key={group.category} aria-label={group.category}>
                  <h3 className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
                    {group.category}
                  </h3>
                  <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {group.items.map((app) => {
                      const pinned = isPinned(app.id);
                      return (
                        <li
                          key={app.id}
                          className="flex items-center gap-3 rounded-[16px] border border-line bg-card p-2.5 transition-colors hover:bg-soft/60"
                        >
                          <Link
                            href={app.href}
                            onClick={onClose}
                            className="flex min-w-0 flex-1 items-center gap-3 no-underline"
                          >
                            <span className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-[13px] border", app.tileTone)}>
                              <Icon name={app.icon} size={TILE_ICON_SIZE} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[15px] font-semibold text-ink">
                                {app.name}
                              </span>
                              <span className="block truncate text-[13px] text-muted">
                                {app.subtitle}
                              </span>
                            </span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => togglePin(app.id)}
                            aria-label={pinned ? `Unpin ${app.name}` : `Pin ${app.name}`}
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
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
