import type { Metadata } from "next";
import Link from "next/link";
import { OfflinePill, PageHeader, ReportBlock } from "@core/ui";
import { AppsPicker } from "@features/app-shell";
import { STORE } from "@features/catalog";

export const metadata: Metadata = { title: "Apps" };

export default function AppsPage() {
  const apps = Object.entries(STORE).filter(([, row]) => !row.hiddenFromStore);
  return (
    <>
      <PageHeader title="Apps" sub="Pin apps to the phone bar. Slot 3 stays the center AI." />
      <ul className="grid gap-3 sm:grid-cols-2">
        {apps.map(([id, row]) => (
          <li key={id} className="rounded-[16px] border border-line p-4">
            <p className="font-semibold">{row.storeName}</p>
            <p className="text-[15px] text-muted">{row.tagline}</p>
            <Link href={row.universalPath} className="tap-link">Open</Link>
          </li>
        ))}
      </ul>
      <p className="mt-4"><Link href="/chat" className="tap-link">Center AI stays on Ask</Link></p>
      <p className="mt-2"><a href="/api/og?title=HorseGPT&sub=Quiet%20Barn">Preview card</a></p>
      <OfflinePill pending={false} />
      <ReportBlock targetHref="/apps" />
      <AppsPicker rows={apps.map(([id, row]) => ({ id, label: row.storeName }))} />
    </>
  );
}
