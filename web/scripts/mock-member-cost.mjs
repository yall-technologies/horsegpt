// Sample answer of admin_member_cost() for the dev stand-in: made-up totals.
const plan = (slug, name, members, paying, money_cents, ai_cents, ai_calls) => ({ slug, name, members, paying, money_cents, ai_cents, ai_calls });
export const memberCost = () => ({
  plans: [plan("free", "Free", 40, 0, 0, 220, 310), plan("plus", "Plus", 8, 8, 16000, 410, 520), plan("pro", "Pro", 2, 2, 20000, 960, 700)],
  no_member_ai_cents: 90, unpriced_calls: 12, card_fee_share: 0.044, bills: { hosting: 45, texts: 12.5, other: null },
});
