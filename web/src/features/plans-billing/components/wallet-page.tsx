import "server-only";
import { PageHeader, Card, Badge, EntityShell, ButtonLink } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { TIER_COUNT, accrueFourTiers, selfReferralBlocked } from "../domain/lane4-tiers";
import { gate2Stage, payoutReleaseAllowed, type Gate2Row } from "../domain/lane4-gate2";
import { WalletGateActions } from "./wallet-gate-actions";

const PREVIEW_GROSS_CENTS = 10_000;

type GateSnap = {
  signatures?: number; dual_key_count?: number; w8_on_file?: boolean; w9_on_file?: boolean;
  agreement_version?: string | null; agreement_signed?: boolean; lockbox_tax?: boolean;
  kyc_kyb?: boolean; ofac_clear?: boolean; admin_qualified?: boolean; hold_until?: string | null;
  now_ms?: number;
};

export async function WalletPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const svc = supabaseService();
  const flags = ((await sb.rpc("flags")).data ?? []) as { key: string; enabled: boolean }[];
  const on = (k: string) => flags.find((f) => f.key === k)?.enabled === true;
  const snap = ((await sb.rpc("lane4_wallet_gate")).data ?? {}) as GateSnap;
  const sigRead = await sb.from("payout_signatures").select("id", { count: "exact", head: true });
  const holdMs = snap.hold_until ? Date.parse(snap.hold_until) : null;
  const signatures = Math.max(snap.signatures ?? 0, sigRead.count ?? 0);
  const row: Gate2Row = {
    agreementVersion: snap.agreement_version ?? null,
    agreementSigned: snap.agreement_signed === true,
    lockboxTax: snap.lockbox_tax === true,
    kycKyb: snap.kyc_kyb === true,
    ofacClear: snap.ofac_clear === true,
    adminQualified: snap.admin_qualified === true,
    holdUntilMs: holdMs,
    dualKeyCount: snap.dual_key_count ?? 0,
    signatures,
  };
  const nowMs = snap.now_ms ?? holdMs ?? 0;
  const stage = gate2Stage(row, nowMs);
  const canRelease = payoutReleaseAllowed(row, nowMs);
  const settingsClient = svc ?? sb;
  const settings = ((await settingsClient.from("system_settings").select("key, value")
    .in("key", ["learn_affiliate_pool_bps", "learn_affiliate_tier_bps"])).data ?? []) as
    { key: string; value: unknown }[];
  const poolBps = Number(settings.find((s) => s.key === "learn_affiliate_pool_bps")?.value ?? 0);
  const tierRaw = settings.find((s) => s.key === "learn_affiliate_tier_bps")?.value;
  let tierBps = Array.isArray(tierRaw) ? tierRaw.map(Number).filter((n) => Number.isFinite(n)) : [];
  if (tierBps.length === 0) {
    const rpcTiers: number[] = [];
    for (let i = 0; i < TIER_COUNT; i++) {
      const res = await sb.rpc("lane4_tier_bps", { p_tier: i + 1 });
      if (typeof res.data === "number" && res.data > 0) rpcTiers.push(res.data);
    }
    tierBps = rpcTiers;
  }
  const downline = me
    ? ((await sb.from("affiliate_downline").select("inviter_identity_id").eq("member_identity_id", me.userId).maybeSingle()).data as { inviter_identity_id?: string | null } | null)
    : null;
  const inviter = downline?.inviter_identity_id ?? null;
  const chain = inviter && me && !selfReferralBlocked(me.userId, inviter) ? [inviter] : [];
  const tiers = accrueFourTiers(PREVIEW_GROSS_CENTS, poolBps, tierBps, chain);
  return (
    <div className="grid gap-4">
      <PageHeader title="HorseGPT Wallet" sub="Yalls Cash is a non-custodial USDC wallet. Send, request, split, pay by handle, or use Stripe Onramp." />
      <EntityShell entityType="person" entityUuid={me?.userId ?? ""} title={me?.handle ?? "Member"} role="Owner" claimed={Boolean(me)}>
        <Card>
          <p className="mb-2">InviteClub earnings show from day one. USDC payout release stays locked until Gate 2.</p>
          <div className="flex flex-wrap gap-2">
            <Badge tone={stage === "released" ? "ok" : "warn"}>{stage === "pending" ? "Pending" : stage === "held" ? "Held" : "Released"}</Badge>
            <Badge>Yalls Cash</Badge>
            <Badge>{canRelease ? "Release ready" : "Release locked"}</Badge>
          </div>
          <ul className="mt-3 grid gap-1 text-[15px]">
            <li>Versioned affiliate agreement</li>
            <li>W-9 {snap.w9_on_file ? "on file" : "missing"} · W-8 {snap.w8_on_file ? "on file" : "missing"}</li>
            <li>Partner KYC / KYB</li>
            <li>Hold window, then per-payout OFAC</li>
            <li>Admin qualification and dual-key signing ({row.signatures} of {row.dualKeyCount})</li>
            <li>Active residual tiers: {tiers.length}</li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <ButtonLink href="/pay" variant="gold">Yalls Pay</ButtonLink>
            <ButtonLink href="/invite">InviteClub</ButtonLink>
          </div>
          <WalletGateActions canRelease={canRelease} isAdmin={me?.isAdmin === true} ownerId={me?.userId ?? ""} />
          {!on("counsel_branded_debit") ? <p className="mt-3 text-muted">Branded debit card stays off.</p> : null}
          {!on("counsel_token") ? <p className="text-muted">Token stays off.</p> : null}
          {!on("counsel_points_public") ? <p className="text-muted">Public Points stay off.</p> : null}
        </Card>
      </EntityShell>
    </div>
  );
}
