import Link from "next/link";
import { Card, ErrorState, Photo } from "@core/ui";
import { listPhotoMatches, type MatchedAd } from "../server/photo-matches";
import { decidePhotoMatchAction } from "../services/decide-photo-match-action";
import { Section, when } from "./bits";
import { ReasonForm } from "./reason-form";

function AdSide({ label, ad }: { label: string; ad: MatchedAd }) {
  return (
    <div className="grid min-w-0 content-start gap-1">
      <h3 className="text-[15px] text-muted">{label}</h3>
      <p className="font-semibold long-text"><Link href={`/market/${ad.id}`} className="underline">{ad.title}</Link></p>
      <p className="text-[15px]">{ad.sellerNo ? <Link href={`/members/${ad.sellerNo}`} className="underline">{ad.seller}</Link> : ad.seller} · started {when(ad.posted)}</p>
      <ul className="flex flex-wrap gap-2">
        {ad.photos.map((url, i) => <li key={url} className="relative h-28 w-36 overflow-hidden rounded-[12px]"><Photo src={url} alt={`${label}, photo ${i + 1}`} sizes="144px" className="h-full w-full object-cover" /></li>)}
      </ul>
    </div>
  );
}

/** Ads held because a photo is already in another member's ad, with both ads side by side and staff's three answers. */
export async function PhotoMatches() {
  const { rows, state } = await listPhotoMatches();
  return (
    <Section id="photo-matches" title="Ads using another ad's photos" sub="Held as drafts until you decide. The first one posted isn't always the owner of the photos.">
      {state !== "ok" ? <ErrorState title="Held ads can't be read right now" body="Reload to try again. Nothing was changed." />
        : !rows.length ? <p className="text-muted">None waiting.</p>
        : (
          <ul className="grid gap-3">
            {rows.map((m) => (
              <li key={m.waiting.id}>
                <Card className="grid gap-3">
                  <div className="grid gap-4 md:grid-cols-2">
                    <AdSide label="Waiting ad" ad={m.waiting} />
                    {m.others.map((o) => <AdSide key={o.id} label="Already live" ad={o} />)}
                  </div>
                  <ReasonForm action={decidePhotoMatchAction} hidden={{ listing: m.waiting.id }} idPrefix={`pm-${m.waiting.id}`}
                    reasonLabel="Your reason (saved in the audit log)"
                    buttons={[
                      { value: "refuse", label: "Keep it down" },
                      { value: "allow", label: "Allow both" },
                      { value: "allow_take_down", label: "Allow it, take the live one down", variant: "danger", confirm: "Tap again to take it down" },
                    ]} />
                </Card>
              </li>
            ))}
          </ul>
        )}
    </Section>
  );
}
