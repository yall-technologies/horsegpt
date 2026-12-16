"use client";
import { useState, useSyncExternalStore, type ReactNode } from "react";

const EVT = "hg-sec-change";
const subscribe = (cb: () => void) => { window.addEventListener(EVT, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", cb); }; };
import { Icon } from "@/components/ui/icons";

/** A page section that opens and closes from its header, remembering the choice on this device. */
export function Collapsible({ id, title, count, defaultOpen = true, children }: { id: string; title: string; count?: number | null; defaultOpen?: boolean; children: ReactNode }) {
  const key = `hg-sec-${id}`;
  const saved = useSyncExternalStore(subscribe, () => { try { return localStorage.getItem(key); } catch { return null; } }, () => null);
  const open = saved === "1" ? true : saved === "0" ? false : defaultOpen;
  const toggle = () => { try { localStorage.setItem(key, open ? "0" : "1"); window.dispatchEvent(new Event(EVT)); } catch { /* private mode: no memory */ } };
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h2 id={id} className="m-0">
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={`${id}-body`} className="flex min-h-12 w-full items-center gap-3 rounded-[12px] text-left">
          <span className="min-w-0 flex-1">{title}</span>
          {count != null && count > 0 && <span className="rounded-full border border-line bg-card px-2.5 py-0.5 text-[14.5px] font-semibold text-muted num">{count}</span>}
          <Icon name={open ? "chevronDown" : "chevronRight"} size={20} className="shrink-0 text-muted" />
        </button>
      </h2>
      <div id={`${id}-body`} hidden={!open} className="grid gap-2">{children}</div>
    </section>
  );
}

/** Shows the first few rows of a long list, with a "Show all" button for the rest. */
export function ShowMore({ children, first = 5, label = "rows" }: { children: ReactNode[]; first?: number; label?: string }) {
  const [all, setAll] = useState(false);
  const items = children;
  const shown = all ? items : items.slice(0, first);
  return (
    <>
      {shown}
      {items.length > first && (
        <li className="list-none">
          <button type="button" onClick={() => setAll((a) => !a)} aria-expanded={all} className="flex min-h-12 w-full items-center justify-center px-4 font-semibold text-teal-dark underline">
            {all ? "Show fewer" : `Show all ${items.length} ${label}`}
          </button>
        </li>
      )}
    </>
  );
}
