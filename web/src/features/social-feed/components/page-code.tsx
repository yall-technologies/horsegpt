"use client";
import { DownloadQr, QrSvg } from "@/components/tools/qr";
import { useBrowserValue } from "@core/ui/use-browser-value";

/** A code for a barn door or a trailer: scanning it opens this page. */
export function PageCode({ path, name }: { path: string; name: string }) {
  const url = useBrowserValue(() => `${window.location.origin}${path}`, "");
  if (!url) return null;
  return <div className="grid justify-items-start gap-2 pb-4"><p className="font-semibold">Scan to open {name}</p><QrSvg text={url} label={`Code that opens ${name}`} /><DownloadQr text={url} fileName={name} /></div>;
}
