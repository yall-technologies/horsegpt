"use client";
import { DownloadQr, QrSvg } from "@/components/tools/qr";
import { useBrowserValue } from "@core/ui/use-browser-value";

const SIZE = 200;
/** The page's address as a code to scan: for a stall door, a trailer or a business card. */
export function ShareCode({ path, name, file }: { path: string; name: string; file: string }) {
  const url = useBrowserValue(() => window.location.origin + path, "");
  if (!url) return null;
  return (
    <div className="grid justify-items-start gap-3">
      <QrSvg text={url} label={`Code that opens ${name}`} size={SIZE} />
      <DownloadQr text={url} fileName={file} />
      <p className="text-[15px] text-muted">Print it for a stall door, a trailer or a card. It still works after you change the address.</p>
    </div>
  );
}
