"use client";
import { PrintStyles } from "@/components/tools/print-styles";
import { QrSvg } from "@/components/tools/qr";
import { fmtDay } from "@/lib/care-dates";
import { Button, Photo } from "@core/ui";
import { CODE } from "../config/limits";
import { alertWord, type OpenAlert } from "../domain/alert";
import { looksLike, tagPage } from "../domain/tag-view";

/** One printed page: photo, what the horse looks like, where it was last seen, and a code that reaches the owner. */
export function AlertPoster({ alert: a, photoUrl, site }: { alert: OpenAlert; photoUrl: string | null; site: string }) {
  const name = a.barn_name || a.name;
  const looks = looksLike({ ...a, foal_year: null });
  return (
    <div className="grid gap-4">
      <PrintStyles />
      <div data-noprint><Button variant="primary" icon="file" onClick={() => window.print()}>Print the poster</Button></div>
      <article data-print data-testid="poster" aria-label={`Poster for ${name}`} className="grid gap-3 rounded-[16px] border-2 border-ink bg-white p-6 text-center text-ink">
        <p className="text-[44px] font-bold uppercase leading-none">{alertWord(a.kind)} horse</p>
        <Photo src={photoUrl} alt={`Photo of ${name}`} className="mx-auto max-h-[420px] w-full rounded-[12px] object-contain" />
        <h2 className="text-[34px] leading-tight long-text">{name}</h2>
        {looks && <p className="text-[21px] long-text">{looks}</p>}
        {a.markings && <p className="text-[18px] long-text">Markings: {a.markings}</p>}
        <p className="text-[21px] font-semibold long-text">Last seen {fmtDay(a.seen_on)}, {a.place}</p>
        {a.details && <p className="text-[17px] long-text whitespace-pre-wrap">{a.details}</p>}
        {a.token && <div className="grid justify-items-center gap-2 border-t-2 border-ink pt-4"><QrSvg text={`${site}${tagPage(a.token)}`} label={`Code to reach the owner of ${name}`} size={CODE.poster} /><p className="text-[19px] font-semibold">Seen this horse? Scan to reach the owner.</p></div>}
      </article>
    </div>
  );
}
