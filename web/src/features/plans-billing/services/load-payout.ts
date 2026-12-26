import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { Gate2Row } from "../domain/lane4-gate2";

type Gate = {
  signatures?: number; dual_key_count?: number; w8_on_file?: boolean; w9_on_file?: boolean; agreement_version?: string | null;
  agreement_signed?: boolean; lockbox_tax?: boolean; kyc_kyb?: boolean; ofac_clear?: boolean; admin_qualified?: boolean;
  hold_until?: string | null; now_ms?: number;
};

/** Every check a payout has to pass, and the payout waiting for the member, if there is one. Null when it can't be read. */
export async function loadPayout(): Promise<{ row: Gate2Row; nowMs: number; payoutId: string | null } | null> {
  const sb = await supabaseServer();
  const [gate, payout] = await Promise.all([
    sb.rpc("lane4_wallet_gate"),
    sb.from("pay_intents").select("id").eq("kind", "payout").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (gate.error || !gate.data) return null;
  const g = gate.data as Gate;
  const holdUntilMs = g.hold_until ? Date.parse(g.hold_until) : null;
  return {
    row: {
      agreementVersion: g.agreement_version ?? null, agreementSigned: g.agreement_signed === true, lockboxTax: g.lockbox_tax === true,
      kycKyb: g.kyc_kyb === true, ofacClear: g.ofac_clear === true, adminQualified: g.admin_qualified === true,
      holdUntilMs, dualKeyCount: g.dual_key_count ?? 0, signatures: g.signatures ?? 0,
    },
    nowMs: g.now_ms ?? 0,
    payoutId: (payout.data?.id as string | undefined) ?? null,
  };
}
