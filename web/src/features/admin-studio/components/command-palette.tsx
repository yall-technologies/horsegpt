"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cx } from "@core/ui/cx";
import { filterNavItems } from "../domain/nav-pillars";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const matches = filterNavItems(query);
  const safeIndex = matches.length === 0 ? 0 : Math.min(activeIndex, matches.length - 1);

  useEffect(() => {
    function onKeyDown(ev: KeyboardEvent) {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k") {
        ev.preventDefault();
        setOpen((prev) => !prev);
        return;
      }
      if (ev.key === "/" && !open && !isTypingTarget(ev.target)) {
        ev.preventDefault();
        setOpen(true);
        return;
      }
      if (ev.key === "Escape" && open) {
        ev.preventDefault();
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const id = window.setTimeout(() => {
      setQuery("");
      setActiveIndex(0);
      inputRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(id);
  }, [open]);

  function selectHref(href: string) {
    setOpen(false);
    router.push(href);
  }

  function onInputKeyDown(ev: React.KeyboardEvent<HTMLInputElement>) {
    if (ev.key === "ArrowDown" && matches.length > 0) {
      ev.preventDefault();
      setActiveIndex((prev) => (prev + 1) % matches.length);
    } else if (ev.key === "ArrowUp" && matches.length > 0) {
      ev.preventDefault();
      setActiveIndex((prev) => (prev - 1 + matches.length) % matches.length);
    } else if (ev.key === "Enter" && matches[safeIndex]) {
      ev.preventDefault();
      selectHref(matches[safeIndex].href);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-12 w-full items-center justify-between rounded-[12px] border border-line bg-card px-3 text-left text-[14px] text-muted hover:text-ink"
        aria-label="Open Founder OS command palette"
      >
        <span>Jump to screen...</span>
        <kbd className="rounded border border-line px-1.5 py-0.5 text-[12px] font-semibold text-ink">Cmd+K</kbd>
      </button>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Founder OS quick jump"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-20"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-[16px] border border-line bg-card shadow-xl"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="border-b border-line p-3">
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(ev) => {
                  setQuery(ev.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder="Type a screen, pillar, or keyword (e.g. ai chats, dlq, ingestion)..."
                className="w-full bg-transparent text-[15px] text-ink outline-none"
              />
            </div>
            <ul className="max-h-80 overflow-y-auto p-2">
              {matches.length === 0 ? (
                <li className="px-3 py-4 text-[14px] text-muted">No matching Founder OS screens.</li>
              ) : (
                matches.map((item, idx) => (
                  <li key={item.href}>
                    <button
                      type="button"
                      onClick={() => selectHref(item.href)}
                      className={cx(
                        "flex min-h-12 w-full items-center justify-between rounded-[10px] px-3 text-left text-[14px]",
                        idx === safeIndex ? "bg-line/60 font-semibold text-ink" : "text-ink hover:bg-line/40",
                      )}
                    >
                      <span>{item.label}</span>
                      <span className="text-[12px] text-muted">{item.pillar}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
