"use client";
import Link from "next/link";
import { DownloadQr, QrSvg } from "@/components/tools/qr";
import { PrintStyles } from "@/components/tools/print-styles";
import { Button } from "@core/ui";
import { CODE } from "../config/limits";
import { tagPage } from "../domain/tag-view";

/** The code to print for the halter, trailer or stall. */
export function TagCode({ token, name, site }: { token: string; name: string; site: string }) {
  const address = `${site}${tagPage(token)}`;
  return (
    <div className="grid gap-3">
      <PrintStyles />
      <div data-print data-testid="tag-code" className="flex items-center gap-4 rounded-[16px] border-2 border-ink bg-white p-4 text-ink">
        <QrSvg text={address} label={`Tag code for ${name}`} size={CODE.tag} />
        <div className="min-w-0"><p className="text-[24px] font-bold leading-tight long-text">{name}</p><p>Found me? Scan to reach my people.</p></div>
      </div>
      <div className="flex flex-wrap items-center gap-2" data-noprint>
        <Button icon="file" onClick={() => window.print()}>Print the tag</Button>
        <DownloadQr text={address} fileName={`tag-${name}`} />
        <Link href={tagPage(token)} className="inline-flex min-h-12 items-center font-semibold">See what a finder sees</Link>
      </div>
    </div>
  );
}
