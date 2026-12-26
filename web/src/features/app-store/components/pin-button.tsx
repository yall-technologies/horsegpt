"use client";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import type { StoreApp } from "../domain/types";
import { useApps } from "./apps-context";

const STAR = 20;

export function PinButton({ app }: { app: StoreApp }) {
  const { isPinned, togglePin } = useApps();
  const on = isPinned(app.key);
  if (!app.pinnable) return null;
  return (
    <button type="button" onClick={() => togglePin(app.key)} aria-pressed={on} aria-label={on ? `Unpin ${app.name}` : `Pin ${app.name}`}
      className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-full", on ? "bg-gold-soft text-gold-ink hover:bg-gold-line" : "text-muted hover:bg-soft hover:text-ink")}>
      <Icon name="star" size={STAR} fill={on ? "currentColor" : "none"} />
    </button>
  );
}
