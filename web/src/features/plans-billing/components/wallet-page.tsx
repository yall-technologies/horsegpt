import "server-only";
import { PageHeader, Card, Badge, EntityShell, ButtonLink } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { gate2Stage, type Gate2Row } from "../domain/lane4-gate2";

export async function WalletPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const flags = ((await sb.rpc("flags")).data ?? []) as { key: string; enabled: boolean }[];
  const on = (k: string) => flags.find((f) => f.key === k)?.enabled === true;
  const gate = me
    ? ((await sb.from("affiliate_gate2").select("agreement_version, agreement_signed_at, lockbox_tax, kyc_kyb, ofac_clear, admin_qualified, hold_until, stage").eq("owner_id", me.userId).maybeSingle()).data as Record<string, unknown> | null)
    : null;
  const row: Gate2Row = {
    agreementVersion: (gate?.agreement_version as string | null) ?? null,
    agreementSigned: Boolean(gate?.agreement_signed_at),
    lockboxTax: gate?.lockbox_tax === true,
    kycKyb: gate?.kyc_kyb === true,
    ofacClear: gate?.ofac_clear === true,
    adminQualified: gate?.admin_qualified === true,
    holdUntilMs: gate?.hold_until ? Date.parse(String(gate.hold_until)) : null,
    dualKeyCount: 2,
    signatures: 0,
  };
  const stage = ((gate?.stage as "pending" | "held" | "released" | undefined) ?? gate2Stage(row, row.holdUntilMs ?? 0));
  return (
    <div className="grid gap-4">
      <PageHeader title="HorseGPT Wallet" sub="Yalls Cash is a non-custodial USDC wallet. Send, request, split, pay by handle, or use Stripe Onramp." />
      <EntityShell entityType="person" entityUuid={me?.userId ?? ""} title={me?.handle ?? "Member"} role="Owner" claimed={Boolean(me)}>
        <Card>
          <p className="mb-2">InviteClub earnings show from day one. USDC payout release stays locked until Gate 2.</p>
          <div className="flex flex-wrap gap-2">
            <Badge tone={stage === "released" ? "ok" : "warn"}>{stage === "pending" ? "Pending" : stage === "held" ? "Held" : "Released"}</Badge>
            <Badge>Yalls Cash</Badge>
          </div>
          <ul className="mt-3 grid gap-1 text-[15px]">
            <li>Versioned affiliate agreement</li>
            <li>W-9 or W-8 in Lockbox</li>
            <li>Partner KYC / KYB</li>
            <li>Hold window, then per-payout OFAC</li>
            <li>Admin qualification and dual-key signing</li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <ButtonLink href="/pay" variant="gold">Yalls Pay</ButtonLink>
            <ButtonLink href="/invite">InviteClub</ButtonLink>
          </div>
          {!on("counsel_branded_debit") ? <p className="mt-3 text-muted">Branded debit card stays off.</p> : null}
          {!on("counsel_token") ? <p className="text-muted">Token stays off.</p> : null}
          {!on("counsel_points_public") ? <p className="text-muted">Public Points stay off.</p> : null}
        </Card>
      </EntityShell>
    </div>
  );
}
