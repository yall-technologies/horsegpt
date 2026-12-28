import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { REGISTRY_SOURCE, pathLabel, type Ancestor } from "@/lib/registry";
import { analyseCross, nickNote, normName, pct, type CrossAnalysis } from "@/lib/breeding/inbreeding";
import { horseLabel, listPlannedCrosses, myHorses, registrySearch } from "@/lib/data/breeding";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Field, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/breeding/action-form";
import { GuidanceNote, Section } from "@/components/breeding/bits";
import { HorsePicker, type MyPick } from "@/components/breeding/horse-picker";
import { deletePlanAction, savePlanAction } from "../actions-ops";
import { CrossRecordSection } from "./_parts/cross-record";
import { GENS, Pedigree } from "./_parts/pedigree";
import { resolve } from "./_parts/resolve";

export const metadata: Metadata = { title: "Plan a cross" };

// Hypothetical mating: two pedigrees side by side, shared ancestors highlighted, the planned foal's inbreeding
// (Wright's coefficient over 5 generations) and a plain-words note. Save the cross to your plans.
export default async function PlanPage({ searchParams }: { searchParams: Promise<{ m?: string; s?: string; mn?: string; sn?: string }> }) {
  const sp = await searchParams;
  const [horses, plans] = await Promise.all([myHorses(), listPlannedCrosses()]);
  const mineRows = horses.rows;
  // Links from a sentence carry names (?mn=Dobe&sn=Sample Rusty Drifter): find the horse by that name when no horse was picked.
  const byName = async (ref: string | undefined, name: string | undefined, sexOk: (sex: string | null) => boolean): Promise<string | undefined> => {
    if (ref || !name?.trim()) return ref;
    const n = normName(name);
    const own = mineRows.find((h) => sexOk(h.sex) && normName(h.name) === n);
    if (own) return `a:${own.id}`;
    const hit = (await registrySearch(name.trim().slice(0, 80))).rows.find((r) => normName(r.name) === n);
    return hit ? `r:${hit.horse_id}` : undefined;
  };
  const [mRef, sRef] = await Promise.all([
    byName(sp.m, sp.mn, (x) => !x || ["mare", "filly", "unknown"].includes(x)), byName(sp.s, sp.sn, (x) => !x || ["stallion", "colt", "unknown"].includes(x)),
  ]);
  const [mare, stallion] = await Promise.all([resolve(mRef, mineRows), resolve(sRef, mineRows)]);
  if (mare && !mare.name) mare.name = await nameOf(mare.registryId, sp.mn);
  if (stallion && !stallion.name) stallion.name = await nameOf(stallion.registryId, sp.sn);
  const mareOpts: MyPick[] = mineRows.filter((h) => !h.sex || ["mare", "filly", "unknown"].includes(h.sex)).map((h) => ({ ref: `a:${h.id}`, label: horseLabel(h) }));
  const stallionOpts: MyPick[] = mineRows.filter((h) => !h.sex || ["stallion", "colt", "unknown"].includes(h.sex)).map((h) => ({ ref: `a:${h.id}`, label: horseLabel(h) }));
  const a = mare && stallion && mare.ped.length + stallion.ped.length > 0 ? analyseCross(stallion.name, asEntries(stallion.ped), mare.name, asEntries(mare.ped), GENS) : null;
  const note = a && mare && stallion ? nickNote(a, stallion.name, mare.name) : null;
  const shared = new Set(a?.common.map((c) => c.name) ?? []);
  const mareSire = mare?.ped.find((x) => x.path === "S")?.ancestor_name ?? mare?.typedSire ?? null;

  return (
    <div className="mx-auto grid max-w-[1100px] gap-6">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title="Plan a cross" sub="Pick a mare and a stallion. See both pedigrees, the ancestors they share and the foal's inbreeding."
        action={<ButtonLink href="/breeding/match" variant="secondary" icon="search">What to breed her to</ButtonLink>} />

      <div className="grid gap-3 md:grid-cols-2">
        <Suspense><HorsePicker param="m" title="Mare" mine={mareOpts} current={mare ? { ref: mare.ref, name: mare.name } : null} /></Suspense>
        <Suspense><HorsePicker param="s" title="Stallion" mine={stallionOpts} current={stallion ? { ref: stallion.ref, name: stallion.name } : null} /></Suspense>
      </div>

      {!mare || !stallion ? (
        <EmptyState icon="horse" title={!mare && !stallion ? "Pick a mare and a stallion" : !mare ? "Now pick the mare" : "Now pick the stallion"}
          body="From your horses or the registry. Pedigrees come from the registry copy HorseGPT keeps." />
      ) : (mare.problem && stallion.problem) || (!mare.ped.length && !stallion.ped.length) ? (
        <ErrorState title="No pedigrees to compare" body={mare.problem ?? stallion.problem ?? "Neither horse has a pedigree on file. Try the registered names."} />
      ) : a && note ? (
        <>
          <Card className="grid gap-4">
            <div className="grid gap-4 md:grid-cols-[220px_1fr] md:items-start">
              <div>
                <p className="text-[15px] text-muted">Foal&apos;s inbreeding (Wright)</p>
                <p className="text-[36px] font-bold leading-tight num">{pct(a.coi)}</p>
                <p className="text-[14px] text-muted">{GENS} generations of each parent</p>
              </div>
              <div className="grid gap-2">
                <h2 className="text-[19px]">{note.headline}</h2>
                <ul className="grid list-disc gap-1 pl-5">{note.lines.map((l) => <li key={l}>{l}</li>)}</ul>
              </div>
            </div>
            <GuidanceNote>A nick is how well two families have crossed before; this note only reads the shared lines in the pedigrees. Results of other foals of this cross matter more. Talk with your vet about inherited conditions (HYPP, HERDA, GBED, PSSM1) and test both parents.</GuidanceNote>
            {(mare.problem || stallion.problem) && <p className="text-[15px]">{mare.problem ? `${mare.name}: ${mare.problem}` : `${stallion.name}: ${stallion.problem}`}</p>}
          </Card>

          {a.common.length > 0 && (
            <Section id="common-h" title="Ancestors on both sides">
              <div className="overflow-x-auto rounded-[16px] border border-line bg-card">
                <table className="w-full min-w-[560px] text-left text-[15px]">
                  <thead><tr className="border-b border-line text-muted"><th className="px-4 py-2 font-semibold">Ancestor</th><th className="px-4 py-2 font-semibold">In {stallion.name}&apos;s pedigree</th><th className="px-4 py-2 font-semibold">In {mare.name}&apos;s pedigree</th><th className="px-4 py-2 font-semibold">Adds</th></tr></thead>
                  <tbody>
                    {a.common.map((c) => (
                      <tr key={c.name} className="border-b border-line last:border-0">
                        <td className="px-4 py-2 font-semibold"><span className="rounded-[6px] bg-gold-soft px-1.5">{c.name}</span></td>
                        <td className="px-4 py-2">{c.sirePaths.map((p) => (p ? pathLabel(p) : "The horse himself")).join("; ")}</td>
                        <td className="px-4 py-2">{c.damPaths.map((p) => (p ? pathLabel(p) : "The mare herself")).join("; ")}</td>
                        <td className="px-4 py-2 num">{c.share > 0 ? pct(c.share) : "Counted through a closer ancestor"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          )}

          <Section id="ped-h" title="Pedigrees side by side" sub={<>Shared ancestors are marked <span className="rounded-[6px] bg-gold-soft px-1.5 font-semibold text-ink">gold</span> with &ldquo;both sides&rdquo;. Source: {REGISTRY_SOURCE}.</>}>
            <div className="grid gap-4 lg:grid-cols-2">
              <Pedigree title={stallion.name} ped={stallion.ped} shared={shared} problem={stallion.problem} />
              <Pedigree title={mare.name} ped={mare.ped} shared={shared} problem={mare.problem} />
            </div>
          </Section>

          <Section id="save-h" title="Save this cross">
            {mare.ref.startsWith("a:") || mare.ref.startsWith("r:") ? (
              <ActionForm action={savePlanAction} submit="Save to my plans" hidden={{ mare: mare.ref.startsWith("a:") ? mare.ref : `r:${mare.registryId}`, stallion: stallion.ref.startsWith("a:") ? stallion.ref : `r:${stallion.registryId}` }}>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Name" htmlFor="pl-l"><TextInput id="pl-l" name="label" maxLength={120} defaultValue={`${mare.name} × ${stallion.name}`} /></Field>
                  <Field label="Note (optional)" htmlFor="pl-n"><TextInput id="pl-n" name="note" maxLength={2000} defaultValue={`Inbreeding ${pct(a.coi)}. ${note.headline}.`} /></Field>
                </div>
              </ActionForm>
            ) : null}
          </Section>
        </>
      ) : null}

      {mare && stallion && (
        <Suspense key={`${mare.ref}|${stallion.ref}`} fallback={<p role="status" className="text-muted">Looking up foals of this cross…</p>}>
          <CrossRecordSection stallion={stallion.name} mare={mare.name} mareSire={mareSire} />
        </Suspense>
      )}

      <Section id="saved-h" title="My planned crosses">
        {plans.state === "error" ? <ErrorState title="Your plans can't be read right now" body="Try again in a minute." />
          : !plans.rows.length ? <p className="text-muted">No saved crosses yet.</p>
          : (
            <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
              {plans.rows.map((p) => {
                const m = p.mare_animal_id ? `a:${p.mare_animal_id}` : `r:${p.mare_registry_id}`;
                const s = p.stallion_animal_id ? `a:${p.stallion_animal_id}` : `r:${p.stallion_registry_id}`;
                const [mn = "", sn] = (p.label ?? "").split(" × ");
                const names = sn ? `&mn=${encodeURIComponent(mn)}&sn=${encodeURIComponent(sn)}` : "";
                return (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                    <div className="min-w-0">
                      <Link href={`/breeding/plan?m=${encodeURIComponent(m)}&s=${encodeURIComponent(s)}${names}`} className="font-semibold long-text">{p.label ?? "Planned cross"}</Link>
                      {p.note && <p className="text-[15px] text-muted long-text">{p.note}</p>}
                    </div>
                    <ActionForm action={deletePlanAction} submit="Remove" icon="trash" hidden={{ id: p.id }} className="flex flex-wrap items-center gap-2" variant="secondary" />
                  </li>
                );
              })}
            </ul>
          )}
      </Section>
    </div>
  );
}

const asEntries = (ped: Ancestor[]) => ped.map((x) => ({ path: x.path, name: x.ancestor_name }));

async function nameOf(registryId: string | null, hint: string | undefined): Promise<string> {
  if (hint) return hint.slice(0, 120).toUpperCase();
  return registryId ? `Registry horse ${registryId}` : "Horse";
}
