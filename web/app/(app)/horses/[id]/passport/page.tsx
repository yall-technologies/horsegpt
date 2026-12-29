import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HeightForm, IdPhotoEditor, PassportCard, SEXES, SPECIES, paperState, wordFor } from "@features/my-horses";
import { identityRules, loadGallery, loadIdentity } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { fmtDay, todayIn } from "@/lib/care-dates";
import { loadNumbers } from "@/lib/data/horse-numbers";
import { getHorse, getHorseAccess } from "@/lib/data/horses";
import { getUnits } from "@/lib/data/riding";
import { healthNumbers, papersFor, withEndDate } from "@features/horse-health/server";
import { formatHeight } from "@/lib/units";
import { getTz } from "@core/config/tz";
import { getMe, supabaseServer } from "@core/supabase/server";
import { PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Horse passport" };

export default async function PassportPage({ params }: { params: Promise<{ id: string }> }) {
  const ref = decodeURIComponent((await params).id);
  const [access, { horse }, me] = await Promise.all([getHorseAccess(ref), getHorse(ref), getMe()]);
  const id = access.animalId;
  if (!id || !horse || !me) notFound();
  const sb = await supabaseServer();
  const [identity, numbers, papers, gallery, rules, units, tz, kind, health] = await Promise.all([loadIdentity(id), loadNumbers(id), papersFor([id]), loadGallery(id, me.userId, access.photoPath),
    identityRules(), getUnits(), getTz(), sb.from("animals").select("species").eq("id", id).maybeSingle(), healthNumbers()]);
  const today = todayIn(tz);
  const have = papers.byHorse.get(id);
  const coggins = withEndDate(have?.coggins, health), certificate = withEndDate(have?.health_certificate, health);
  const dates = (p?: { date: string; expiresOn: string | null }) => (p ? `${fmtDay(p.date)}${p.expiresOn ? ` to ${fmtDay(p.expiresOn)}` : ""}` : null);
  const height = identity.heights[0];
  const name = horse.callName || horse.name;
  const failed = identity.failed || papers.failed || numbers.state === "error" || gallery.state === "error";
  return (
    <div className="mx-auto grid w-full max-w-[820px] gap-8">
      <div className="grid gap-5"><BackLink href={`/horses/${encodeURIComponent(ref)}`}>Back to the horse</BackLink>
        <PageHeader title="Horse passport" sub={`Everything that identifies ${name}, on one page to show or print.`} /></div>
      {failed && <p role="alert" className="error-box">Part of the passport didn&rsquo;t load. Reload the page before you print it.</p>}
      <PassportCard passport={{ name: horse.name, callName: horse.callName, photo: access.photoUrl, numbers: numbers.rows, photos: identity.photos,
        facts: [["Kind", wordFor(SPECIES, kind.data?.species)], ["Breed", horse.breed], ["Sex", horse.sex ? wordFor(SEXES, horse.sex) : null], ["Color", horse.color], ["Foaled", horse.foaled ? fmtDay(horse.foaled) : null],
          ["Height", height ? `${formatHeight(height.inches, units.height)}, ${fmtDay(height.measured_on)}` : null], ["Sire", horse.sire], ["Dam", horse.dam], ["Markings", horse.markings ?? null]],
        papers: access.canEdit ? [["Coggins", paperState(coggins, today, rules.paperSoonDays), dates(coggins)], ["Health certificate", paperState(certificate, today, rules.paperSoonDays), dates(certificate)]] : null }} />
      {access.canEdit && (
        <>
          <p>Fix a name, color or marking under <Link href={`/horses/${encodeURIComponent(ref)}/edit`}>Edit horse</Link>. Numbers are on its <Link href={`/horses/${encodeURIComponent(ref)}?tab=info`}>Info tab</Link>. A new Coggins goes in with <Link href={`/health/coggins?horse=${id}`}>Scan Coggins</Link>.</p>
          <section aria-labelledby="height-title" className="grid gap-3"><h2 id="height-title">Height</h2><HeightForm animalId={id} heights={identity.heights} unit={units.height} today={today} /></section>
          <section aria-labelledby="id-photos" className="grid gap-3"><h2 id="id-photos">ID photos and marks</h2>
            {gallery.rows.some((g) => g.id && g.url) ? <IdPhotoEditor animalId={id} name={name} saved={identity.photos} gallery={gallery.rows} kinds={rules.markKinds} most={rules.marksMax} />
              : <p>Add photos of each side on the <Link href={`/horses/${encodeURIComponent(ref)}?tab=photos`}>Photos tab</Link> first, then mark them here.</p>}
          </section>
        </>
      )}
    </div>
  );
}
