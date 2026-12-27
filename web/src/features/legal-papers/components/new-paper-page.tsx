import "server-only";
import { notFound } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { ownHorses } from "../data/own-horses";
import { papers } from "../data/papers";
import { templates } from "../data/templates";
import { isUnder18 } from "../data/under-18";
import { isUuid } from "../domain/form";
import { horseWords, shortName } from "../domain/horse-words";
import { AdultsOnly, Failed, PapersFrame, PartOff, partOn } from "./frame";
import { PaperForm } from "./paper-form";

const DATES = ["starts", "ends", "sale_on", "adopt_on"];
const back = { href: "/deal-papers", label: "All papers" };
const choices = async () => {
  const own = await ownHorses();
  return { failed: own.state !== "ok", rows: own.rows.map((h) => ({ id: h.id, name: shortName(h), words: horseWords(h) })) };
};

/** A new contract. from: an older paper of the member's whose words it starts with, without its dates. */
export async function NewPaperPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ horse?: string; from?: string }> }) {
  const [{ key }, { horse, from }, on] = await Promise.all([params, searchParams, partOn("papers_library")]);
  if (!on) return <PapersFrame title="Start a paper" back={back}><PartOff name="The contract library" /></PapersFrame>;
  if (await isUnder18()) return <PapersFrame title="Start a paper" back={back}><AdultsOnly /></PapersFrame>;
  const [found, horses, me, older] = await Promise.all([templates(key), choices(), getMe(), isUuid(from) ? papers(from) : null]);
  if (found.state !== "ok") return <PapersFrame title="Start a paper" back={back}><Failed what="This contract didn't load" /></PapersFrame>;
  const t = found.rows[0];
  if (!t || !t.enabled) notFound();
  const old = older?.rows.find((p) => p.owner_id === me?.userId && p.template_key === t.key);
  const facts = old?.facts ? Object.fromEntries(Object.entries(old.facts).filter(([k]) => !DATES.includes(k))) : { maker_name: `${me?.firstName ?? ""} ${me?.lastName ?? ""}`.trim() };
  // Without the list the form would quietly take the horse off the paper.
  if (horses.failed && t.horse !== "none") return <PapersFrame title={t.name} back={back}><Failed what="Your horses didn't load" /></PapersFrame>;
  const picked = [old?.horse_uuid, horse].find((h) => horses.rows.some((x) => x.id === h)) ?? undefined;
  return <PapersFrame title={t.name} sub={t.summary} back={back}><PaperForm template={t} horses={horses.rows} horse={picked} facts={facts} /></PapersFrame>;
}

/** Changing a paper that isn't signed by both sides. */
export async function EditPaperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [found, me, horses] = await Promise.all([papers(id), getMe(), choices()]);
  if (found.state !== "ok") return <PapersFrame title="Change the paper" back={back}><Failed what="This paper didn't load" /></PapersFrame>;
  const p = found.rows[0];
  if (!p?.made_here || p.owner_id !== me?.userId || p.status === "signed" || p.off_at || !p.template_key) notFound();
  const kept = await templates(p.template_key), t = kept.rows[0];
  if (kept.state !== "ok" || horses.failed) return <PapersFrame title="Change the paper" back={{ href: `/deal-papers/${id}`, label: "Back to the paper" }}><Failed what="This paper's form didn't load" /></PapersFrame>;
  if (!t) return <PapersFrame title="Change the paper" back={{ href: `/deal-papers/${id}`, label: "Back to the paper" }}><PartOff name="This contract" /></PapersFrame>;
  return (
    <PapersFrame title="Change the paper" sub={p.sent_at ? "The other side has this paper. A change takes both names off, and they are told." : undefined} back={{ href: `/deal-papers/${id}`, label: "Back to the paper" }}>
      <PaperForm template={t} horses={horses.rows} paper={p.id} horse={p.horse_uuid ?? undefined} facts={p.facts ?? {}} />
    </PapersFrame>
  );
}
