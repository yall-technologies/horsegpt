import "server-only";
import { stripe } from "./stripe-request";

// Fee, charge and card fingerprint for an invoice (written to horsegpt.invoices). Best effort: the invoice
// row is still written without them.
export async function invoiceExtras(invoice: Record<string, unknown>): Promise<Record<string, unknown>> {
  try {
    let chargeId = typeof invoice.charge === "string" ? invoice.charge : null;
    let paymentIntentId = typeof invoice.payment_intent === "string" ? invoice.payment_intent : null;
    if (!chargeId && typeof invoice.id === "string") {
      const pays = await stripe<{ data: { payment?: { payment_intent?: string; charge?: string } }[] }>("GET", "/invoice_payments", {
        invoice: invoice.id,
        limit: 1,
      });
      const p = pays.data[0]?.payment;
      chargeId = p?.charge ?? null;
      paymentIntentId = paymentIntentId ?? p?.payment_intent ?? null;
      if (!chargeId && paymentIntentId) {
        const pi = await stripe<{ latest_charge?: string }>("GET", `/payment_intents/${paymentIntentId}`);
        chargeId = pi.latest_charge ?? null;
      }
    }
    if (!chargeId) return paymentIntentId ? { payment_intent_id: paymentIntentId } : {};
    const charge = await stripe<{
      id: string;
      payment_intent?: string;
      balance_transaction?: { fee?: number } | string | null;
      payment_method_details?: { card?: { fingerprint?: string } };
    }>("GET", `/charges/${chargeId}`, { expand: ["balance_transaction"] });
    const bt = charge.balance_transaction;
    return {
      charge_id: charge.id,
      payment_intent_id: paymentIntentId ?? charge.payment_intent ?? null,
      fee_cents: bt && typeof bt === "object" && typeof bt.fee === "number" ? bt.fee : null,
      payer_fingerprint: charge.payment_method_details?.card?.fingerprint ?? null,
    };
  } catch {
    return {};
  }
}
