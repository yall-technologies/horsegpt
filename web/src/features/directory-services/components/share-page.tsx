"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { QrCode } from "@/components/events/qr";

const QR_SIZE = 180;
/** Sends the page's link to another app, or shows it as a code to scan at a show or print on a card. */
export function SharePage({ path }: { path: string }) {
  const [url, setUrl] = useState("");
  const [said, setSaid] = useState("");
  const open = async () => {
    const full = new URL(path, window.location.origin).toString();
    if (typeof navigator.share === "function") await navigator.share({ url: full }).catch(() => undefined);
    setUrl(url ? "" : full);
  };
  const copy = () => navigator.clipboard.writeText(url).then(() => setSaid("Link copied."), () => setSaid("Press and hold the link to copy it."));
  return (
    <div className="grid gap-2">
      <Button variant="ghost" icon="share" aria-expanded={Boolean(url)} onClick={() => void open()}>Share</Button>
      {url && (
        <div className="grid justify-items-start gap-2 rounded-[16px] border border-line bg-card p-4">
          <QrCode text={url} label="Code that opens this page" size={QR_SIZE} />
          <p className="long-text text-[14.5px]">{url}</p>
          <Button size="sm" icon="copy" onClick={() => void copy()}>Copy link</Button>
          <p role="status" className="text-[14.5px] text-muted empty:hidden">{said}</p>
        </div>
      )}
    </div>
  );
}
