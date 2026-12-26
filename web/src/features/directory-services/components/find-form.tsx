import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@core/ui/button";
import { US_STATES } from "@core/config/states";
import { NearMeButton } from "@/components/directory/near-me";
import { DISCIPLINES, PRO_TYPES } from "@/lib/directory-core";
import type { BizTerms } from "../data/terms";
import { isNear, onlyOwnPages, REACHES, searchQuery, STAR_CHOICES, type ProSearch } from "../domain/search";
import { PickField, TextField, TickField } from "./fields";
import { Fold } from "./frame";

const [WORDS_MAX, TOWN_MAX] = [80, 80];
/** The search: what, where, and the finer filters folded away until they're needed. */
export function FindForm({ s, terms }: { s: ProSearch; terms: BizTerms }) {
  const near = isNear(s);
  return (
    <form role="search" action="/directory" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <TextField label="Name or what you need" name="q" type="search" defaultValue={s.q} maxLength={WORDS_MAX} className="[&_input]:min-h-14" placeholder="For example: corrective shoeing" />
      <div className="grid gap-3 sm:grid-cols-2">
        <PickField label="Kind" name="kind" defaultValue={s.type} options={PRO_TYPES} any="Any kind" />
        <PickField label="Discipline" name="discipline" defaultValue={s.discipline} options={DISCIPLINES.map((d) => [d, d] as const)} any="Any discipline" />
        <PickField label="State" name="state" defaultValue={s.state} options={US_STATES} any="Any state" />
        <TextField label="Town" name="city" defaultValue={s.city} maxLength={TOWN_MAX} autoComplete="address-level2" />
      </div>
      <Fold title="More filters" open={onlyOwnPages(s) || s.open || Boolean(s.sort || s.miles)}>
        <div className="grid gap-x-3 sm:grid-cols-2">
          <TickField label="Taking clients" name="accepting" value="1" defaultChecked={s.accepting} />
          <TickField label="Comes to you" name="comes" value="1" defaultChecked={s.comes} />
          <TickField label="Open now" name="open" value="1" defaultChecked={s.open} />
          <TickField label="Verified by HorseGPT" name="verified" value="1" defaultChecked={s.verified} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <PickField label="Known for" name="tag" defaultValue={s.tag} options={terms.choices("tag")} any="Anything" />
          <PickField label="Service, product or lessons" name="category" defaultValue={s.category} options={terms.choices("category")} any="Any of them" />
          <PickField label="Reviews" name="stars" defaultValue={s.stars} options={STAR_CHOICES.map((n) => [n, `${n} stars or more`] as const)} any="Any" />
          <PickField label="Sort by" name="sort" defaultValue={s.sort} options={[["rating", "Best reviewed"]]} any={near ? "Nearest" : "Verified, then name"} />
          {near && <PickField label="How far" name="miles" defaultValue={s.miles} options={REACHES.map((m) => [m, `Within ${m} miles`] as const)} any="Usual distance" />}
        </div>
        <p className="text-[14.5px] text-muted">These filters only find businesses that run their own page here.</p>
      </Fold>
      {near && <><input type="hidden" name="lat" value={String(s.lat)} /><input type="hidden" name="lng" value={String(s.lng)} /></>}
      <div className="flex flex-wrap items-start gap-2">
        <Button type="submit" variant="primary" icon="search">Search</Button>
        <Suspense fallback={null}><NearMeButton /></Suspense>
        {(searchQuery(s) || near) && <Link href="/directory" className="inline-flex min-h-12 items-center px-2 font-semibold">Clear</Link>}
      </div>
    </form>
  );
}
