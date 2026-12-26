import { accrueFourTiers } from "@features/plans-billing";
import { DataTable, Section, td, usd } from "./bits";

const EXAMPLE_CENTS = 10_000;
const LEVELS = ["Who invited the buyer", "Who invited them", "One level up", "Two levels up"];

/** What the live Admin settings pay inviters, worked out the same way the database does it. */
export function InviteSplit({ poolBps, levelBps }: { poolBps: number; levelBps: number[] }) {
  const rows = accrueFourTiers(EXAMPLE_CENTS, poolBps, levelBps, LEVELS);
  return (
    <Section id="split" title="What inviters earn" sub={`On a sale that leaves ${usd(EXAMPLE_CENTS)} after costs, with the settings as they are now.`}>
      <DataTable caption="What inviters earn" head={["Who", "Gets", "Level"]}>
        {rows.map((r) => (
          <tr key={r.tier}><td className={td}>{r.recipient}</td><td className={`${td} tabular-nums`}>{usd(r.cents)}</td><td className={td}>{r.tier}</td></tr>
        ))}
      </DataTable>
    </Section>
  );
}
