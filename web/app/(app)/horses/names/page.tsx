import type { Metadata } from "next";
import { NAME_MAX } from "@features/my-horses";
import { checkName } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { Button, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Check a horse name" };
const SHORTEST = 2;

export default async function NamesPage({ searchParams }: { searchParams: Promise<{ name?: string }> }) {
  const name = (await searchParams).name?.replace(/\s+/g, " ").trim().slice(0, NAME_MAX) ?? "";
  const found = name.length >= SHORTEST ? await checkName(name) : null;
  const taken = found ? found.here + found.exactRecords : 0;
  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-6">
      <BackLink href="/horses">Horses</BackLink>
      <PageHeader title="Check a horse name" sub="See who already has it before you send in papers." />
      <form action="/horses/names" className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="field"><label htmlFor="foal-name">Name</label><input id="foal-name" name="name" defaultValue={name} minLength={SHORTEST} maxLength={NAME_MAX} required autoComplete="off" className="input min-h-12" /></div>
        <Button type="submit" variant="primary">Check it</Button>
      </form>
      {found?.problem && <p role="alert" className="error-box">{found.problem}</p>}
      {found && (
        <section aria-labelledby="answer" className="grid gap-3" data-testid="name-answer">
          <h2 id="answer" className="long-text">{taken ? `${name} is taken` : found.problem ? `${name} wasn’t fully checked` : `Nobody here has ${name}`}</h2>
          {taken > 0 && <p>{[found.here && `${found.here} in HorseGPT`, found.exactRecords && `${found.exactRecords} in the registry records we hold`].filter(Boolean).join(" and ")}.</p>}
          {found.close.length + found.records.length > 0 && <div className="grid gap-1"><h3>Names close to it</h3><ul className="flex flex-wrap gap-2">{[...new Set([...found.close, ...found.records])].map((n) => <li key={n} className="rounded-full border border-line bg-card px-3 py-1">{n}</li>)}</ul></div>}
          <p className="text-muted">Your breed registry has its own list and rules for names, so it has the last word.</p>
        </section>
      )}
    </div>
  );
}
