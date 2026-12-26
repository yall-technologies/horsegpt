"use client";
import Link from "next/link";
import { Icon } from "@core/ui/icons";
import type { StoreApp } from "../domain/types";
import { AppIcon } from "./app-icon";
import { PinButton } from "./pin-button";
import { useApps } from "./apps-context";

const MORE_SIZE = 20;
export const appPage = (key: string) => `/apps/${key}`;

/** One app in a list: tap the row to open it, the star to pin it, the dots for its page. */
export function AppLine({ app, onOpen }: { app: StoreApp; onOpen?: () => void }) {
  const { appByKey } = useApps();
  const real = app.sameAs ? appByKey(app.sameAs) : undefined;
  return (
    <li className="flex items-center gap-1 rounded-[16px] border border-line bg-card py-1.5 pl-3 pr-1.5">
      <Link href={app.href} onClick={onOpen} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 text-ink no-underline">
        <AppIcon icon={app.icon} tone={app.tone} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold">{app.name}</span>
          <span className="block truncate text-[14px] text-muted">{real ? <><span>Opens</span> {real.name}</> : app.tagline}</span>
        </span>
      </Link>
      {!real && <PinButton app={app} />}
      <Link href={app.made ? app.href : appPage(app.key)} onClick={onOpen} aria-label={`About ${app.name}`}
        className="grid h-12 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink"><Icon name="more" size={MORE_SIZE} /></Link>
    </li>
  );
}
