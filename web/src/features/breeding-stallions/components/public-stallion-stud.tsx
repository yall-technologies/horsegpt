import Link from "next/link";
import { centsLabel, methodLabel } from "@/lib/incentives";
import { Icon } from "@core/ui/icons";
import { Photo } from "@core/ui/photo";
import type { FoundStallion } from "../services/find-stallions";

/** His photo, his own words and where he stands. */
export function PublicStallionStud({ m, photo, about }: { m: FoundStallion; photo: string | null; about: string | null }) {
  return (
    <section aria-labelledby="stud-h" className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <h2 id="stud-h" className="text-[19px]">Standing at stud</h2>
      <Photo src={photo} alt={`Photo of ${m.name}`} className="h-auto max-h-[420px] w-full rounded-[12px] object-cover md:max-w-[480px]" />
      {about && <p className="whitespace-pre-line long-text">{about}</p>}
      <dl className="grid gap-x-6 gap-y-2 text-[16px] sm:grid-cols-2">
        <div><dt className="text-[14.5px] font-semibold text-muted">Stud fee</dt><dd className="font-semibold num">{m.fee_cents != null ? `${centsLabel(m.fee_cents)}${m.fee_year ? ` for ${m.fee_year}` : ""}` : "On request"}</dd></div>
        <div><dt className="text-[14.5px] font-semibold text-muted">Standing at</dt><dd className="long-text">
          {m.standing_profile_slug ? <Link href={`/profiles/${encodeURIComponent(m.standing_profile_slug)}`} className="underline">{m.station_name ?? "Farm page"}</Link> : m.station_name ?? "Not listed"}
          {m.state ? `, ${m.state}` : ""}
        </dd></div>
        <div><dt className="text-[14.5px] font-semibold text-muted">Breeding methods</dt><dd>{m.methods?.length ? m.methods.map(methodLabel).join(", ") : "Ask the station"}</dd></div>
        <div><dt className="text-[14.5px] font-semibold text-muted">Description</dt><dd>{[m.color, m.breed, m.foal_year ? `foaled ${m.foal_year}` : null].filter(Boolean).join(", ") || "Not listed"}</dd></div>
      </dl>
      <p className="text-[15px] text-muted">Fee and methods are set by the member who stands him. HorseGPT doesn&apos;t take payment; you pay the stallion owner directly.</p>
      {m.standing_profile_slug && (
        <p><Link href={`/messages/new?profile=${encodeURIComponent(m.standing_profile_slug)}`} className="inline-flex min-h-12 items-center gap-2 font-semibold underline"><Icon name="envelope" size={18} />Message about booking</Link></p>
      )}
    </section>
  );
}
