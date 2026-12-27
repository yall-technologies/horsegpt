import Link from "next/link";
import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { isUuid } from "@core/forms/read";
import { ActButton, inBook } from "@features/money";
import { longDate, todayIn } from "@/lib/care-dates";
import { lossDropAction } from "../actions/loss-drop-action";
import { photoDropAction } from "../actions/photo-drop-action";
import { bookOf } from "../data/book";
import { formChoices } from "../data/form-choices";
import { lossesOf, lossHorses, photosOf } from "../data/losses";
import { nameOf } from "../domain/choices";
import { keepPick, type Loss, type LossPhoto } from "../domain/loss";
import { lossDue, type Program } from "../domain/program";
import { amount, Fact, Own } from "./facts";
import { Failed, FundFrame, FundGate } from "./frame";
import { LossSheet, PhotoAdd } from "./loss-forms";

const Num = ({ n }: { n: number }) => <span className="num">{n}</span>;
const Day = ({ d }: { d: string }) => <span className="num">{longDate(d)}</span>;

function Photos({ photos, failed, lossId }: { photos: LossPhoto[]; failed: boolean; lossId: string }) {
  return (
    <section aria-labelledby="l-photos" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <h2 id="l-photos" className="text-[19px]">Photos and papers</h2>
      {failed && <p role="alert">These didn&apos;t load. Reload the page to see them.</p>}
      {!failed && photos.length === 0 && <p>None yet. Take them before you clean up.</p>}
      <ul className="grid">{photos.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line py-2 first:border-t-0">
          {p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="long-text inline-flex min-h-12 min-w-0 items-center font-semibold" data-no-translate>{p.name}</a> : <span className="min-w-0"><Own>{p.name}</Own><span className="block text-muted">This file didn&apos;t open. Reload the page to try again.</span></span>}
          <ActButton action={photoDropAction} fields={{ id: p.id }} label="Remove" sure="Tap again to remove it" about={p.name} variant="ghost" />
        </li>
      ))}</ul>
      <PhotoAdd lossId={lossId} />
    </section>
  );
}
function MayPay({ list, l, today }: { list: Program[]; l: Loss; today: string }) {
  if (!list.length) return null;
  return (
    <section aria-labelledby="l-may"><h2 id="l-may" className="mb-2 text-[19px]">Programs for this kind of loss</h2>
      <ul className="grid gap-2">{list.map((p) => { const due = lossDue(p, l.day); return <li key={p.id}><Link href={`/fund/programs/${p.key}`} className="long-text inline-flex min-h-12 items-center font-semibold">{p.name}</Link>{due && <p className="text-muted"><span>{due < today ? "Its last day has passed" : "Report it by"}</span> <Day d={due} /></p>}</li>; })}</ul>
    </section>
  );
}

async function One({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const got = isUuid(id) ? await bookOf("fund_losses", id) : null;
  if (!got) notFound();
  const back = { href: inBook("/fund/losses", got.book), label: "All losses" };
  const [{ state, rows: [l] }, photos, { choices, programs }, horses, tz] = await Promise.all([lossesOf(got.book, id), photosOf(id), formChoices(got.book), lossHorses(got.book), getTz()]);
  if (state !== "ok") return <FundFrame title="Loss" back={back}><Failed what="This loss didn't load." /></FundFrame>;
  if (!l) notFound();
  const today = todayIn(tz), program = programs.find((p) => p.id === l.programId), due = program && !l.toldOn ? lossDue(program, l.day) : null, horse = l.horseId ? horses.get(l.horseId) : undefined;
  const own = { ...choices, horses: keepPick(choices.horses, l.horseId, horse ?? "The horse saved here"), programs: keepPick(choices.programs, l.programId, program?.name ?? "The program saved here") };
  return (
    <FundFrame title="Loss" back={back} sub={<><span>{nameOf(choices.kinds, l.kind)}</span>, <span>{nameOf(choices.causes, l.cause)}</span></>}>
      <p className="long-text whitespace-pre-line text-[18px] font-semibold" data-no-translate>{l.what}</p>
      <dl className="grid gap-1">
        <Fact label="Day it happened"><Day d={l.day} /></Fact><Fact label="Last day">{l.until && <Day d={l.until} />}</Fact>
        <Fact label="Horse">{horse && <Own>{horse}</Own>}</Fact>
        <Fact label="How many">{l.howMany !== null && <Num n={l.howMany} />}</Fact><Fact label="Weight of each (lb)">{l.weightLb !== null && <Num n={l.weightLb} />}</Fact><Fact label="What it was worth">{amount(l.worthCents)}</Fact>
        <Fact label="Where">{l.place && <Own>{l.place}</Own>}</Fact><Fact label="Who saw it">{l.witness && <Own>{l.witness}</Own>}</Fact>
        <Fact label="Program">{program?.name}</Fact><Fact label="Report it by">{due && <Day d={due} />}</Fact><Fact label="You told the office">{l.toldOn && <Day d={l.toldOn} />}</Fact>
        <Fact label="Notes">{l.notes && <Own>{l.notes}</Own>}</Fact>
      </dl>
      {due && due < today && <p className="font-semibold text-error">The last day to report it has passed. Call the office anyway and ask.</p>}
      <div className="flex flex-wrap items-start gap-2"><LossSheet barnId={l.barnId} loss={l} today={today} choices={own} /><ActButton action={lossDropAction} fields={{ id }} label="Remove" sure="Tap again to remove it and its photos" about={l.what} next={back.href} variant="ghost" /></div>
      <Photos photos={photos.rows} failed={photos.state !== "ok"} lossId={id} />
      {!program && <MayPay list={programs.filter((p) => p.active && p.afterLoss && (!p.lossKinds.length || p.lossKinds.includes(l.kind)))} l={l} today={today} />}
    </FundFrame>
  );
}
export const LossPage = ({ params }: { params: Promise<{ id: string }> }) => <FundGate>{() => <One params={params} />}</FundGate>;
