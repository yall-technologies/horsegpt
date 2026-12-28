"use client";
import { QrSvg } from "@/components/tools/qr";
import { cx } from "@core/ui/cx";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { scanPath, SHEETS, type SheetSize } from "../domain/kits";

export type SheetWords = { name: string; place: string | null; headline: string; line: string | null; offer: { value: string; title: string; code: string } | null; code: string };
// A phone shows the big words smaller, so they don't split. Paper always gets the full size.
const LOOK: Record<SheetSize, { head: string; body: string; qr: number }> = {
  flyer: { head: "text-[40px] md:text-[64px] print:text-[64px]", body: "text-[26px]", qr: 300 },
  stall: { head: "text-[36px] md:text-[44px] print:text-[44px]", body: "text-[22px]", qr: 220 },
  table: { head: "text-[32px] md:text-[36px] print:text-[36px]", body: "text-[20px]", qr: 180 },
  trailer: { head: "text-[48px] md:text-[92px] print:text-[92px]", body: "text-[26px] md:text-[34px] print:text-[34px]", qr: 380 },
};

function Face({ size, w, url, turned }: { size: SheetSize; w: SheetWords; url: string; turned?: boolean }) {
  const look = LOOK[size];
  return (
    <div className={cx("grid grid-cols-[minmax(0,1fr)] content-center justify-items-center gap-4 p-6 text-center [&_svg]:h-auto [&_svg]:max-w-full", turned && "rotate-180")}>
      <p className={cx("font-bold leading-[1.05] long-text", look.head)}>{w.headline}</p>
      {w.line && <p className={cx("long-text", look.body)}>{w.line}</p>}
      {w.offer && <p className={cx("rounded-[16px] border-4 border-ink px-5 py-3 font-bold", look.body)}>{w.offer.value}: {w.offer.title}<span className="block font-normal">Scan to save it. Code {w.offer.code}</span></p>}
      {url && <QrSvg text={url} label={`Code that opens ${w.name}`} size={look.qr} />}
      <p className={cx("font-semibold long-text", look.body)}>{w.name}{w.place && <span className="block font-normal">{w.place}</span>}</p>
      <p className="text-[16px]">{url.replace(/^https?:\/\//, "")}</p>
    </div>
  );
}

/** Each sheet of a kit on its own printed page. A table tent prints twice, one side upside down, so it stands after one fold. */
export function KitSheets({ sheets, words }: { sheets: readonly SheetSize[]; words: SheetWords }) {
  const url = useBrowserValue(() => `${window.location.origin}${scanPath(words.code)}`, "");
  return sheets.map((s) => (
    <section key={s} aria-label={SHEETS[s].name} className="grid grid-cols-[minmax(0,1fr)] gap-2 print:break-after-page">
      <h2 className="text-[19px] print:hidden">{SHEETS[s].name} <span className="font-normal text-muted">{SHEETS[s].words}</span></h2>
      <div className="grid min-h-[240mm] grid-cols-[minmax(0,1fr)] border-2 border-ink bg-white text-ink print:border-0">{s === "table" && <Face size={s} w={words} url={url} turned />}<Face size={s} w={words} url={url} /></div>
    </section>
  ));
}
