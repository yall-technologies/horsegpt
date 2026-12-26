import type { Metadata } from "next";
import Link from "next/link";
import { OfflinePill, PageHeader, ReportBlock } from "@core/ui";
import { AppsPicker } from "@features/app-shell";
import { hasMoved } from "@core/config/moved-screens";
import { STORE } from "@features/catalog";

export const metadata: Metadata = { title: "Apps" };

export default function AppsPage() {
  const apps = Object.entries(STORE).filter(
    ([, row]) => !row.hiddenFromStore && Boolean(row.universalPath) && !hasMoved(row.universalPath)
  );
  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        title="Apps"
        sub="Open any HorseGPT app or star your favorites to keep them pinned in the Apps dock."
      />
      <AppsPicker
        rows={apps.map(([id, row]) => ({
          id,
          label: row.storeName,
          href: row.universalPath,
          tagline: row.tagline,
          category: row.storeCategory,
          iconBgHex: row.iconBgHex,
        }))}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <Link href="/chat" className="tap-link">
          Open Center AI
        </Link>
        <a href="/api/og?title=HorseGPT&sub=Quiet%20Barn" className="tap-link">Preview share card</a>
        <OfflinePill pending={false} />
      </div>
      <ReportBlock targetHref="/apps" />
    </div>
  );
}
