"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { CATEGORY_ORDER, getStoreApps, usePinnedApps, type DockAppItem } from "../config/pinned-apps";

const LAST = CATEGORY_ORDER.length;
const rank = (category: string) => { const i = CATEGORY_ORDER.indexOf(category); return i < 0 ? LAST : i; };

// Every app as icons in a grid, like a phone's home screen: favorites first, then by kind, with a filter box.
// "Edit" turns taps into add or remove from favorites. The Apps page and the Apps sheet are this same grid.
export function AppLibrary({ onOpen }: { onOpen?: () => void }) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(false);
  const { pinnedIds, isPinned, togglePin } = usePinnedApps();
  const apps = useMemo(() => getStoreApps(), []);
  const q = query.trim().toLowerCase();
  const groups = useMemo(() => {
    const by = new Map<string, DockAppItem[]>();
    for (const a of apps) {
      if (q && ![a.name, a.subtitle, a.category].some((x) => x.toLowerCase().includes(q))) continue;
      by.set(a.category, [...(by.get(a.category) ?? []), a]);
    }
    return [...by].sort(([a], [b]) => rank(a) - rank(b));
  }, [apps, q]);
  const pinned = pinnedIds.map((id) => apps.find((a) => a.id === id)).filter((a): a is DockAppItem => Boolean(a));
  const grid = (items: DockAppItem[]) => (
    <ul className="grid grid-cols-4 gap-x-1 gap-y-4 sm:grid-cols-6 lg:grid-cols-8">
      {items.map((a) => <li key={a.id}><AppIcon app={a} editing={editing} pinned={isPinned(a.id)} onPin={() => togglePin(a.id)} onOpen={onOpen} /></li>)}
    </ul>
  );
  return (
    <div className="grid gap-6">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Icon name="search" size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input type="search" data-dock-focus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find an app" aria-label="Filter apps"
            className="min-h-11 w-full rounded-full bg-soft pl-11 pr-4 text-[16px] placeholder:text-muted" />
        </div>
        <button type="button" onClick={() => setEditing((v) => !v)} aria-pressed={editing}
          className="min-h-11 rounded-full px-3 text-[15px] font-semibold text-teal-ink hover:bg-soft">{editing ? "Done" : "Edit"}</button>
      </div>
      {editing && <p role="status" className="-mt-3 text-[14px] text-muted">Tap an app to add it to your favorites or take it off.</p>}
      {!q && pinned.length > 0 && <section aria-label="Favorites" className="grid gap-3"><h2 className="text-[17px]">Favorites</h2>{grid(pinned)}</section>}
      {groups.length === 0 ? <p className="py-8 text-center text-[15px] text-muted">No apps match &ldquo;{query.trim()}&rdquo;.</p>
        : groups.map(([name, items]) => <section key={name} aria-label={name} className="grid gap-3"><h2 className="text-[17px]">{name}</h2>{grid(items)}</section>)}
    </div>
  );
}

function AppIcon({ app, editing, pinned, onPin, onOpen }: { app: DockAppItem; editing: boolean; pinned: boolean; onPin: () => void; onOpen?: () => void }) {
  const look = "flex w-full flex-col items-center gap-1.5 rounded-[14px] py-1 text-center text-ink no-underline hover:text-ink active:scale-95";
  const face = (
    <>
      <span className={cx("relative grid h-[60px] w-[60px] place-items-center rounded-[15px]", app.tileTone)}>
        <Icon name={app.icon} size={28} />
        {editing && (
          <span className={cx("absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full", pinned ? "bg-gold text-ink" : "bg-ink text-main")}>
            <Icon name={pinned ? "check" : "plus"} size={14} />
          </span>
        )}
      </span>
      <span className="w-full truncate text-[12px] leading-4">{app.name}</span>
    </>
  );
  return editing
    ? <button type="button" onClick={onPin} aria-pressed={pinned} aria-label={pinned ? `Unpin ${app.name}` : `Pin ${app.name}`} className={look}>{face}</button>
    : <Link href={app.href} onClick={onOpen} title={app.subtitle} className={look}>{face}</Link>;
}
