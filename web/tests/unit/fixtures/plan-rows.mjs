// Test fixture only: plan rows shaped like horsegpt.plans (the seeded numbers). The app never reads this;
// it reads the table, which the Owner edits on the admin panel.
const L = (photo, deep, papers, research, choice, prio, gb) => ({
  photo_pdf_per_day: photo, deep_per_day: deep, paper_reads_per_day: papers, research_per_month: research,
  model_choice: choice, priority: prio, storage_gb: gb,
});
const row = (slug, name, cents, cap, extra, limits) => ({
  slug, name, tagline: `${name} plan`, price_cents: cents, yearly_price_cents: cents * 10, per_seat: false,
  price_note: null, daily_cap: cap, fair_use: false, recommended: false, active: true, ...extra, ...limits,
});

export const PLAN_ROWS = [
  row("free", "Free", 0, 3, { sort: 10 }, L(1, 0, 10, 0, false, "none", 5)),
  row("starter", "Starter", 800, 30, { sort: 20 }, L(5, 10, 25, 2, false, "none", 25)),
  row("plus", "Plus", 2000, 100, { sort: 30, recommended: true }, L(25, null, 100, 10, true, "none", 100)),
  row("pro", "Pro", 10000, 300, { sort: 40 }, L(100, null, 300, 50, true, "busy", 500)),
  row("max", "Max", 20000, 600, { sort: 50, fair_use: true }, L(200, null, 600, 150, true, "first", 1000)),
  row("business", "Business", 2500, 100, { sort: 60, per_seat: true, price_note: "Per seat" }, L(25, null, 100, 10, true, "none", 100)),
];
