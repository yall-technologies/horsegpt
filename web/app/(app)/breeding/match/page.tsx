import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { horseLabel, isMareLike, myHorses, parseDollars } from "@/lib/data/breeding";
import { isMethod } from "@/lib/data/breeding-types";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { LoadingPage } from "@core/ui/skeleton";
import { MatchForm, MatchList } from "@features/breeding-stallions/server";

export const metadata: Metadata = { title: "What to breed her to" };

type SP = { mare?: string; max_fee?: string; method?: string; state?: string };

export default async function MatchPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const horses = await myHorses();
  const mares = horses.rows.filter(isMareLike);
  const mare = mares.find((h) => h.id === sp.mare) ?? null;
  const maxFee = (sp.max_fee ?? "").trim().slice(0, 12);
  const method = sp.method && isMethod(sp.method) ? sp.method : "";
  const state = /^[A-Za-z]{2}$/.test((sp.state ?? "").trim()) ? (sp.state ?? "").trim().toUpperCase() : "";
  const filters = { maxFeeCents: maxFee ? parseDollars(maxFee) : null, method: method || null, state: state || null };

  return (
    <div className="mx-auto grid max-w-[900px] gap-4">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title="What to breed her to" sub="Pick a mare. See members' stallions that are open, with the reasons for each." />
      {horses.state === "error" ? <ErrorState title="Your horses can't be read right now" body="Try again in a minute." />
        : !mares.length ? <EmptyState icon="horse" title="Add your mare first" body="Once she is in your horses, you can see stallions for her here." action={{ label: "Add a horse", href: "/horses/new" }} />
        : (
          <>
            <MatchForm mares={mares.map((h) => ({ id: h.id, label: horseLabel(h) }))} values={{ mare: mare?.id ?? "", maxFee, method, state }} />
            {maxFee && filters.maxFeeCents == null && <p role="alert" className="error-box">That fee isn&apos;t a number we can read, so it isn&apos;t used.</p>}
            {mare ? (
              <Suspense key={JSON.stringify([mare.id, filters])} fallback={<LoadingPage label="Checking pedigrees and results…" />}>
                <MatchList mare={{ id: mare.id, name: mare.name, registry_ref: mare.registry_ref }} filters={filters} />
              </Suspense>
            ) : <EmptyState icon="search" title="Pick a mare" body="Then tap Show stallions." />}
          </>
        )}
    </div>
  );
}
