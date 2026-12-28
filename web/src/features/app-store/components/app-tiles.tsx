"use client";
import Link from "next/link";
import type { StoreApp } from "../domain/types";
import { AppIcon } from "./app-icon";

/** A row of icons that slides sideways: pinned apps, and the ones opened lately. */
export function AppTiles({ title, apps, onOpen }: { title: string; apps: readonly StoreApp[]; onOpen?: () => void }) {
  if (!apps.length) return null;
  return (
    <section aria-label={title}>
      <h2 className="mb-2 text-[15px] font-semibold text-muted">{title}</h2>
      <ul className="flex gap-1 overflow-x-auto pb-1" data-no-swipe>
        {apps.map((a) => (
          <li key={a.key} className="shrink-0">
            <Link href={a.href} onClick={onOpen} className="flex min-h-[84px] w-[84px] flex-col items-center gap-1.5 rounded-[14px] px-0.5 py-1.5 text-center text-ink no-underline hover:bg-soft">
              <AppIcon icon={a.icon} tone={a.tone} />
              <span className="line-clamp-2 w-full break-words text-[13px] leading-tight font-semibold">{a.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
