import "server-only";
import { db } from "@core/data/db";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { Icon } from "@core/ui";
import { perMonth, usd, type Kind } from "@/lib/market/core";
import { readRows } from "../data/call";
import { adSettingList } from "../services/ad-setting-list";
import { QuestionList } from "./question-list";
import { Box, Section } from "./section";

type Ad = {
  id: string; kind: Kind; status: string; title: string; description: string | null; price_cents: number | null; price_mode: string | null;
  details: Record<string, unknown>; breed: string | null; sex: string | null; foal_year: number | null; is_mine?: boolean;
};
type Usual = { sales: number; low_cents: number; middle_cents: number; high_cents: number };
type Change = { id: string; old_cents: number | null; new_cents: number | null; created_at: string };

const PERCENT = 100;
const SHOWN = { changes: 20 } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const money = (c: number | null) => (c === null ? "No price" : usd(Number(c)));

/** Price history, what ads like this sold for, cautions, safety tips and public questions. */
export async function AdMarketFacts({ ad }: { ad: Ad }) {
  const { sb, userId } = await db();
  if (!userId) return null;
  const [questionsOn, soldOn, history, tips, scam] = await Promise.all([
    readLiveFlag("market_questions"),
    readLiveFlag("market_sold_prices"),
    sb.from("listing_price_changes").select("id, old_cents, new_cents, created_at").eq("listing_id", ad.id).order("created_at", { ascending: false }).limit(SHOWN.changes),
    adSettingList("market_safety_tips"),
    adSettingList("market_scam_words"),
  ]);
  const changes = (history.data ?? []) as Change[];
  const usual = soldOn
    ? (await readRows<Usual>("market_usual_price", { p_kind: ad.kind, p_details: ad.details, p_breed: ad.breed, p_sex: ad.sex, p_foal_year: ad.foal_year })).rows[0]
    : undefined;
  const priced = !perMonth(ad.kind) && ["fixed", "obo", "adoption_fee"].includes(ad.price_mode ?? "") && ad.price_cents !== null;
  const lowShare = priced && usual && !ad.is_mine ? (await liveNumbers(["ad_low_price_percent"])).ad_low_price_percent : 0;
  const low = Boolean(usual && lowShare && Number(ad.price_cents) * PERCENT < Number(usual.middle_cents) * lowShare);
  const words = `${ad.title} ${ad.description ?? ""}`.toLowerCase();
  const risky = !ad.is_mine && scam.some((w) => words.includes(w.toLowerCase()));

  return (
    <>
      {(low || risky) && (
        <div role="note" className="grid gap-2 rounded-[16px] border border-gold-line bg-gold-soft p-4">
          <p className="flex items-center gap-2 font-semibold"><Icon name="alert" />Take care with this one</p>
          {low && <p>This price is far under what ads like it have sold for. Ask why, and see it before you send anything.</p>}
          {risky && <p>This ad uses words that scammers often use. Never send money or a code to someone you have not met.</p>}
        </div>
      )}
      {usual && (
        <Section id="usual" title="What ads like this sold for">
          <Box>
            <dl className="grid gap-1">
              <div className="flex gap-3"><dt className="w-36 text-muted">Most sold between</dt><dd className="font-semibold num">{usd(Number(usual.low_cents))} – {usd(Number(usual.high_cents))}</dd></div>
              <div className="flex gap-3"><dt className="w-36 text-muted">Middle price</dt><dd className="font-semibold num">{usd(Number(usual.middle_cents))}</dd></div>
              <div className="flex gap-3"><dt className="w-36 text-muted">Sales counted</dt><dd className="font-semibold num">{usual.sales}</dd></div>
            </dl>
          </Box>
        </Section>
      )}
      {changes.length > 0 && (
        <Section id="prices" title="Price history">
          <ul className="grid gap-1" aria-label="Price history">
            {changes.map((c) => (
              <li key={c.id} className="flex flex-wrap gap-x-3 border-b border-line py-2">
                <span className="text-muted">{day(c.created_at)}</span>
                <span className="font-semibold num"><span>{money(c.old_cents)}</span> <span>to</span> <span>{money(c.new_cents)}</span></span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {questionsOn && <QuestionList listingId={ad.id} canAsk={!ad.is_mine && ad.status === "active"} />}
      {!ad.is_mine && tips.length > 0 && (
        <Section id="safety" title="Stay safe">
          <ul className="grid list-disc gap-1 pl-5">{tips.map((t) => <li key={t}>{t}</li>)}</ul>
        </Section>
      )}
    </>
  );
}
