import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { accrueFourTiers } from "../domain/lane4-tiers";

const CENTS_PER_DOLLAR = 100;
const EXAMPLE_CENTS = 10_000;
const LEVELS = ["Level 1", "Level 2", "Level 3", "Level 4"] as const;
const usd = (cents: number) => (cents / CENTS_PER_DOLLAR).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Admin only: what the live affiliate settings pay each level on a $100 sale. Shows nothing until both settings are there. */
export async function TierPreview() {
  const sb = await supabaseServer();
  const { data } = await sb.from("system_settings").select("key, value").in("key", ["learn_affiliate_pool_bps", "learn_affiliate_tier_bps"]);
  const settings = new Map(((data ?? []) as { key: string; value: unknown }[]).map((r) => [r.key, r.value]));
  const pool = Number(settings.get("learn_affiliate_pool_bps"));
  const tiers = settings.get("learn_affiliate_tier_bps");
  if (!Number.isFinite(pool) || !Array.isArray(tiers)) return null;
  return (
    <div className="mb-3 text-[15px]">
      <p className="font-semibold">On a {usd(EXAMPLE_CENTS)} sale</p>
      <dl className="grid gap-1">
      {accrueFourTiers(EXAMPLE_CENTS, pool, tiers.map(Number), LEVELS).map((t) => (
        <div key={t.tier} className="flex justify-between"><dt className="text-muted">{t.recipient}</dt><dd className="num">{usd(t.cents)}</dd></div>
      ))}
      </dl>
    </div>
  );
}
