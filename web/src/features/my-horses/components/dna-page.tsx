import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import { Card, ErrorState, PageHeader } from "@core/ui";
import { dnaAction } from "../actions/dna-action";
import { DNA_STEPS, excludedWords, labWord, priceWords, stepIndex, stepWord } from "../domain/dna-words";
import { ISO_DATE_CHARS } from "../domain/text-limits";
import { dnaFor } from "../services/dna-reads";

export const dnaMetadata: Metadata = { title: "HorseGPT DNA registry" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PULL = ["Pull 20 to 30 hairs from the mane or tail, roots and all.", "Tape them to the card in the kit and let them dry.", "Mail the card back in the envelope. No stamp needed."];

// S18 /horses/[id]/dna: order a parentage kit, follow it step by step, and get HorseGPT papers (a HorseGPT record,
// not a breed registration). A parent the lab excludes is named, with a re-test or a change to the parent on file.
export async function DnaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ordered?: string; error?: string }> }) {
  const [{ id }, note] = await Promise.all([params, searchParams]);
  const animal = decodeURIComponent(id).replace(/^a-/, "");
  if (!UUID.test(animal)) notFound();
  const sb = await supabaseServer();
  const can = (await sb.rpc("can_edit_animal", { p_animal: animal })).data === true;
  const { price, horse, order, papers, error } = await dnaFor(animal);
  if (!horse) notFound();
  const back = `/horses/a-${animal}`;
  const excluded = order ? excludedWords(order.sire_ok, order.dam_ok) : null;
  const startForm = (label: string) => can && (
    <form action={dnaAction}><input type="hidden" name="tool" value="start" /><input type="hidden" name="horse" value={animal} />
      <button type="submit" className="btn btn-primary min-h-12">{label}</button></form>
  );
  return (
    <div className="mx-auto grid max-w-[720px] gap-4">
      <PageHeader title="HorseGPT DNA registry" sub={`${horse.barn_name || horse.name}: a DNA parentage check and HorseGPT papers. Papers say "HorseGPT record, not a breed registration".`} />
      <Link href={back} className="inline-flex min-h-11 items-center">Back to {horse.barn_name || horse.name}</Link>
      {note.ordered && <p role="status" className="notice">Kit ordered. We&rsquo;ll mail it to you; the steps below update as it moves.</p>}
      {note.error && <p role="alert" className="error-box">{note.error.slice(0, 200)}</p>}
      {error ? <ErrorState title="Lab results can't be checked right now." body="Try again in a few minutes. Your order is kept." />
        : !order || order.status === "cancelled" ? (
          <Card className="grid gap-3">
            <h2 className="text-[20px]">{horse.registry_ref ? "Get HorseGPT papers too" : "This horse has no papers on file."}</h2>
            <p>One kit from the {labWord("uc_davis_vgl")} checks {horse.barn_name || horse.name} against the sire and dam on file ({horse.sire ?? "no sire yet"}, {horse.dam ?? "no dam yet"}). Their DNA must be on file or ordered too.</p>
            <p className="text-[20px] font-semibold tabular-nums">{priceWords(price)} a kit</p>
            {can ? startForm("Order DNA kit") : <p className="text-muted">Only this horse&rsquo;s owners and editors can order a kit.</p>}
          </Card>
        ) : (
          <>
            <section aria-labelledby="dna-steps" className="grid gap-2">
              <h2 id="dna-steps">{stepWord(order.status)}</h2>
              <p className="text-[15px] text-muted">{labWord(order.lab)} · {priceWords(order.price_cents)} · ordered <time dateTime={order.created_at}>{order.created_at.slice(0, ISO_DATE_CHARS)}</time></p>
              <ol className="grid gap-2">
                {DNA_STEPS.map(([k, label], i) => {
                  const hit = order.events.find((e) => e.status === k);
                  const done = hit || i <= stepIndex(order.status);
                  return <li key={k} className={`rounded-[12px] border px-3 py-2 ${done ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
                    <span className="font-semibold">{label}</span>{hit && <> · <time dateTime={hit.at}>{hit.at.slice(0, ISO_DATE_CHARS)}</time>{hit.note ? ` · ${hit.note}` : ""}</>}{!done && <span className="text-muted"> · not yet</span>}</li>;
                })}
              </ol>
            </section>
            {order.status === "ordered" || order.status === "kit_sent" ? (
              <section aria-labelledby="dna-pull" className="grid gap-2"><h2 id="dna-pull">When the kit comes</h2>
                <ol className="grid list-decimal gap-1 pl-6">{PULL.map((p) => <li key={p}>{p}</li>)}</ol></section>
            ) : null}
            {order.status === "not_matched" && (
              <Card className="grid gap-2"><h2 className="text-[18px]">Parentage didn&rsquo;t match</h2><p>{excluded ?? "The lab couldn't confirm the parents on file."}</p>
                <div className="flex flex-wrap gap-2">{startForm("Order a re-test")}{can && <Link href={`/horses/a-${animal}/edit#${order.sire_ok === false ? "sire" : "dam"}`} className="btn btn-secondary min-h-12">Change the parent on file</Link>}</div></Card>
            )}
            {papers && <a href={papers} className="btn btn-primary min-h-12 justify-self-start">Open HorseGPT papers (PDF)</a>}
          </>
        )}
    </div>
  );
}
