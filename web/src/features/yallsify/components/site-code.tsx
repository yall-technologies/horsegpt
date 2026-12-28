"use client";
import { DownloadQr, QrSvg } from "@/components/tools/qr";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { sitePath } from "../domain/site";

/** A code for a gate or a trailer: scanning it opens the website and is counted as a scan. */
export function SiteCode({ slug, name }: { slug: string; name: string }) {
  const url = useBrowserValue(() => `${window.location.origin}${sitePath(slug)}?from=code`, "");
  if (!url) return null;
  return <div className="grid justify-items-start gap-2"><p>Print it or put it on a sign. Scanning it opens your website.</p><QrSvg text={url} label={`Code that opens ${name}`} /><DownloadQr text={url} fileName={slug} /></div>;
}
