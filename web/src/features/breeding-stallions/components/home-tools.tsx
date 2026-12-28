import { HomeRow } from "./home-row";

const TOOLS = [
  ["/breeding/match", "Match my mare", "Members' stallions put in order for her, with the reasons."],
  ["/stallions", "Stallion directory", "Fees, places, programs and who is taking bookings."],
  ["/breeding/plan", "Plan a cross", "Two pedigrees side by side, shared ancestors and the foal's inbreeding."],
  ["/breeding/color", "Foal color calculator", "Each color's chance, with the genes behind it."],
  ["/breeding/orders", "Semen orders", "Asked for, shipped, arrived and containers due back."],
  ["/incentives", "Incentive programs", "Rules, stallion lists and deadlines."],
] as const;

export function HomeTools() {
  return (
    <section aria-labelledby="tools-h" className="grid gap-3">
      <h2 id="tools-h">Find, plan and order</h2>
      <ul className="grid gap-2 md:grid-cols-2">{TOOLS.map(([href, title, sub]) => <li key={href}><HomeRow href={href} title={title} sub={sub} /></li>)}</ul>
    </section>
  );
}
