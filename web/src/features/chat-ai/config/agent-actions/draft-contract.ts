import "server-only";
import { z } from "zod";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { liveText } from "@core/policy/live";
import { horseWords, paperProblem, readFacts, TEMPLATE_COLUMNS, type OwnHorse, type PaperField, type Template } from "@features/legal-papers";
import { isErr, opt, str } from "./kit";
import { ownHorse } from "./own-horse";
import { define } from "./types";

const NAME = 80, BOX = 80, WORDS = 1000, BOXES = 30;
const HORSE_BOX = "horse", HORSE_COLUMNS = "id,name,barn_name,foal_year,color,breed,sex,registry_ref,markings";
const FAILED = "The contract could not be saved right now. Try again in a minute.";

async function library(): Promise<Template[] | null> {
  const { sb } = await db();
  const r = await loadRows<Template>(sb.from("legal_templates").select(TEMPLATE_COLUMNS).eq("enabled", true).order("sort_order"));
  return r.state === "ok" ? r.rows : null;
}
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const boxFor = (t: Template, said: string): PaperField | undefined => t.fields.find((f) => same(f.key, said) || same(f.label, said));

/** Starts a contract from the library as the member's own draft. It never sends one and never signs. */
export const draftContractAction = define({
  key: "draft_contract", label: "Start a contract", area: "marketplace", risk: "auto", reach: "private", startsOff: true,
  describe: "Start a horse contract from the DealPapers library as a private draft: bill of sale, lease, boarding, training, consignment, release, co-ownership, land lease, working student, adoption. Fill only what the member said; never make up a name, price, date or term. It is not legal advice, it is not sent and nobody signs it here. If a box name is wrong, the answer lists the right ones.",
  input: z.object({
    contract: str(NAME).describe("Name of the contract, e.g. 'Bill of sale'"), horse: opt(NAME).describe("One of the member's own horses, if the contract is about it"),
    boxes: z.array(z.object({ box: str(BOX), words: str(WORDS).describe("Dollars for money, YYYY-MM-DD for a day") })).max(BOXES).optional(),
  }),
  preview: async (a) => `Start a draft: ${a.contract}`,
  run: async (a) => {
    const all = await library();
    if (!all) return { ok: false, error: FAILED };
    const t = all.find((x) => same(x.name, a.contract) || same(x.key, a.contract));
    if (!t) return { ok: false, error: all.length ? `Pick one of these: ${all.map((x) => x.name).join(", ")}.` : "The contract library is off right now." };
    const typed = new Map<string, string>();
    for (const b of a.boxes ?? []) {
      const f = boxFor(t, b.box);
      if (!f) return { ok: false, error: `"${b.box}" isn't on this contract. Its boxes: ${t.fields.map((x) => x.label).join("; ")}.` };
      typed.set(f.key, b.words);
    }
    const read = readFacts(t.fields, (k) => typed.get(k) ?? "");
    if ("problem" in read) return { ok: false, error: read.problem };
    const horse = a.horse && t.horse !== "none" ? await ownHorse(a.horse) : null;
    if (isErr(horse)) return { ok: false, error: horse.error };
    const { sb } = await db();
    const facts: Record<string, string> = { ...read.facts };
    if (horse && !facts[HORSE_BOX] && t.fields.some((f) => f.key === HORSE_BOX)) {
      const page = await sb.from("animals").select(HORSE_COLUMNS).eq("id", horse.id).maybeSingle<OwnHorse>();
      if (page.data) facts[HORSE_BOX] = horseWords(page.data);
    }
    const { data, error } = await sb.rpc("paper_save", { p_id: null, p_template: t.key, p_animal: horse?.id ?? null, p_facts: facts });
    if (error || typeof data !== "string") return { ok: false, error: (error && paperProblem(error.message)) || FAILED };
    return { ok: true, summary: `Started a draft: ${t.name}. Read it before you send it. ${await liveText("papers_advice_note")}`, result: { table: "dealpapers", id: data }, link: `/deal-papers/${data}` };
  },
  undo: async (r) => {
    if (typeof r.id !== "string") return { ok: false, error: "Nothing to undo." };
    const { sb } = await db();
    // Once it was sent, undoing would call it off for somebody else, so that stays on the paper's own page.
    const { data } = await sb.from("dealpapers").select("sent_at, status").eq("id", r.id).maybeSingle();
    if (data?.sent_at || data?.status === "signed") return { ok: false, error: "This paper was already sent or signed. Open it to call it off." };
    const { error } = await sb.rpc("paper_off", { p_paper: r.id });
    return error ? { ok: false, error: paperProblem(error.message) ?? "Undo didn't go through. Delete the draft on its page." } : { ok: true };
  },
});
