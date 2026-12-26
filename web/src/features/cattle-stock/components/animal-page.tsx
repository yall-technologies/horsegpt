// One animal: its header, warnings and tabs.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@core/ui/badge";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { getTz } from "@core/config/tz";
import { longDate, todayIn } from "@/lib/care-dates";
import { ageText } from "@/lib/stock-use";
import { rightsTo, stockBarns } from "../data/barns";
import { animalFile } from "../data/stock";
import { holdUntil } from "../domain/ready";
import { isHere, kindOf, sexOf, statusOf, usedFor } from "../domain/words";
import { AnimalCareTab } from "./animal-care-tab";
import { AnimalDetailsTab } from "./animal-details-tab";
import { AnimalFamilyTab } from "./animal-family-tab";
import { AnimalMoneyTab } from "./animal-money-tab";
import { AnimalStory } from "./animal-story";
import { AnimalUseTab } from "./animal-use-tab";
import { AnimalWeightTab } from "./animal-weight-tab";

export const animalMetadata: Metadata = { title: "Stock" };

const TABS = [["use", "Use and rest"], ["health", "Health"], ["weight", "Weight"], ["family", "Family"], ["costs", "Costs"], ["details", "Details"], ["story", "Everything"]] as const;

export async function AnimalPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; added?: string }> }) {
  const [{ id }, sp, tz] = await Promise.all([params, searchParams, getTz()]);
  const today = todayIn(tz);
  const [file, barns] = await Promise.all([animalFile(id), stockBarns()]);
  const back = <p className="mb-2"><Link href="/stock" className="inline-flex min-h-11 items-center underline">Back to cattle and stock</Link></p>;
  const s = file.animal;
  if (!s && !file.failed) notFound();
  if (!s) return <>{back}<ErrorState title="This animal can't be read right now" body="Nothing is lost. Try again in a minute." /></>;
  const rights = await rightsTo(s, barns);
  const shown = TABS.filter(([k]) => (k !== "health" || rights.health) && (k !== "costs" || rights.money));
  const tab = shown.find(([k]) => k === sp.tab)?.[0] ?? "use";
  const base = `/stock/${s.id}`;
  const hold = isHere(s) ? holdUntil(file.care, today) : null;
  const props = { animal: s, file, today, edit: rights.edit };
  return (
    <>
      {back}
      <PageHeader title={`Tag ${s.tag}`}
        sub={[s.name, sexOf(s) ?? kindOf(s), s.color, usedFor(s), ageText(s.born_on, today), s.weight_lb ? `${s.weight_lb} lb` : null].filter(Boolean).join(" · ")}
        action={<span className="flex flex-wrap gap-2">{s.status !== "active" && <Badge>{statusOf(s)}{s.status_on ? ` ${longDate(s.status_on)}` : ""}</Badge>}{s.for_sale && <Badge tone="gold">For sale</Badge>}</span>} />
      {sp.added && <p role="status" className="mb-4 rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2">{sp.added === "alone" ? "Added, but it couldn't be put in the herd. Put it in under Details." : "Added. Log its runs below."}</p>}
      {hold && <p role="status" className="mb-4 flex items-start gap-2 rounded-[12px] border border-error-line bg-error-soft px-3 py-2 font-semibold text-error"><Icon name="alert" className="mt-0.5 shrink-0" />Medicine hold through {longDate(hold)}. Don&apos;t sell it for meat until that day has passed.</p>}
      {!rights.health && <p className="mb-4 text-muted">Its medicine records aren&apos;t shared with you, so a hold wouldn&apos;t show here. Ask the owner before it is sold.</p>}
      {file.partFailed && <div className="mb-4"><ErrorState title="Some of its records can't be read right now" body="Nothing is lost. Try again in a minute." /></div>}
      <Tabs label="Animal" current={tab} items={shown.map(([key, label]) => ({ key, label, href: key === "use" ? base : `${base}?tab=${key}` }))} />
      {tab === "use" && <AnimalUseTab {...props} />}
      {tab === "health" && <AnimalCareTab {...props} />}
      {tab === "weight" && <AnimalWeightTab {...props} />}
      {tab === "family" && <AnimalFamilyTab {...props} />}
      {tab === "costs" && <AnimalMoneyTab animal={s} file={file} today={today} />}
      {tab === "details" && <AnimalDetailsTab animal={s} file={file} today={today} rights={rights} barns={barns} />}
      {tab === "story" && <AnimalStory animal={s} file={file} rights={rights} />}
    </>
  );
}
