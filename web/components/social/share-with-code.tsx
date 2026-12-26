"use client";
import { QrSvg } from "@/components/tools/qr";
import { ShareOut } from "@/components/social/share-out";
import { useHydrated } from "@core/ui/use-hydrated";

/** Share a results page: a link for a phone, and a code to hang up at the arena. */
export function ShareWithCode({ path, what, note }: { path: string; what: string; note: string }) {
  const ready = useHydrated();
  return (
    <div className="flex flex-wrap items-start gap-3">
      <ShareOut path={path} what={what} note={note} />
      <details>
        <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold underline">Show a QR code</summary>
        {ready && <QrSvg text={new URL(path, window.location.origin).toString()} label={`QR code for ${what}`} />}
      </details>
    </div>
  );
}
