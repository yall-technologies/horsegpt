import "server-only";
import { ButtonLink, Icon, PageHeader } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { selfReferralBlocked } from "../domain/lane4-tiers";
import { gate2Stage, payoutReleaseAllowed, type Gate2Row } from "../domain/lane4-gate2";
import { myTransfers } from "../services/my-transfers";
import { TierPreview } from "./tier-preview";
import { WalletGateActions } from "./wallet-gate-actions";

type GateSnap = {
  signatures?: number; dual_key_count?: number; w8_on_file?: boolean; w9_on_file?: boolean;
  agreement_version?: string | null; agreement_signed?: boolean; lockbox_tax?: boolean;
  kyc_kyb?: boolean; ofac_clear?: boolean; admin_qualified?: boolean; hold_until?: string | null;
  now_ms?: number;
};

export async function WalletPage() {
  const me = await getMe();
  const sb = await supabaseServer();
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
  if (me) {
    await sb.rpc("lane4_ensure_wallet");
    if (!selfReferralBlocked(me.userId, null)) {
      await sb.rpc("lane4_bind_downline", { p_yalls: me.userId, p_inviter: null, p_kind: "person" });
    }
    await sb.rpc("lane4_reconcile_ledger");
    await sb.rpc("lane4_track_1099", { p_owner: me.userId, p_cents: 0 });
  }
  const activity = me ? await myTransfers(me.userId) : [];
  const before: [string, boolean][] = [
    ["Agreement signed", row.agreementSigned], ["Tax form on file", snap.w9_on_file === true || snap.w8_on_file === true],
    ["Identity checked", row.kycKyb], ["Approved by our team", row.adminQualified],
  ];
  return (
    <div className="mx-auto grid w-full max-w-[620px] gap-5">
      <PageHeader title="Yalls Cash" />
      <section aria-label="Cash" className="grid gap-4 rounded-[24px] bg-card p-5 text-center">
        <p className="text-[15px] text-muted">{stage === "released" ? "Payouts are on" : "Payouts are not on yet"}</p>
        <div className="grid grid-cols-2 gap-2">
          <ButtonLink href="/pay" variant="primary">Pay</ButtonLink>
          <ButtonLink href="/invite">Invite and earn</ButtonLink>
        </div>
      </section>

      <section aria-labelledby="cash-activity" className="grid gap-2">
        <h2 id="cash-activity">Activity</h2>
        {activity.length === 0 ? <p className="text-[15px] text-muted">Money you send or get shows here.</p> : (
          <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] bg-card">
            {activity.map((a) => (
              <li key={a.id} className="flex min-h-16 items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{a.title}</span>
                  <span className="block text-[14px] text-muted">{a.detail}</span>
                </span>
                <span className="num font-semibold">{a.amount}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="cash-before" className="grid gap-2">
        <h2 id="cash-before">Before you can cash out</h2>
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] bg-card">
          {before.map(([label, done]) => (
            <li key={label} className="flex min-h-12 items-center gap-3 px-4 text-[16px]">
              <span className="flex-1">{label}</span>
              {done ? <span className="flex items-center gap-1 text-[14px] text-ok"><Icon name="check" size={18} />Done</span> : <span className="text-[14px] text-muted">Not yet</span>}
            </li>
          ))}
        </ul>
        {canRelease && !me?.isAdmin ? <WalletGateActions canRelease isAdmin={false} ownerId={me?.userId ?? ""} /> : null}
      </section>

      {me?.isAdmin ? (
        <details className="rounded-[16px] bg-card px-4 pb-1">
          <summary className="flex min-h-12 cursor-pointer items-center text-[15px] font-semibold">Admin: payouts</summary>
          <p className="text-[14px] text-muted">{row.signatures} of {row.dualKeyCount} approvals signed.</p>
          <TierPreview />
          <WalletGateActions canRelease={canRelease} isAdmin ownerId={me.userId} />
        </details>
      ) : null}
    </div>
  );
}
