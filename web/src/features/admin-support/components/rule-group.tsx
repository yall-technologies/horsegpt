import Link from "next/link";
import { ruleHref, ruleId, ruleName, type DeskRule } from "../domain/rule-desk";
import { RuleForm } from "./rule-form";

/** One group of rules, closed until it is tapped, so the list of groups fits on a phone. */
export function RuleGroup({ title, rows, open }: { title: string; rows: DeskRule[]; open: boolean }) {
  const id = `g-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <details className="mb-3 rounded-[12px] border border-line" open={open}>
      <summary className="min-h-[44px] cursor-pointer px-4 py-3">
        <h2 id={id} className="inline">{title}</h2> <span className="text-[15px] text-muted">({rows.length})</span>
      </summary>
      <ul aria-labelledby={id} className="grid gap-4 p-4 pt-0">
        {rows.map((r) => (
          <li key={ruleId(r)} className="grid gap-1 rounded-[12px] border border-line p-4">
            {r.kind === "longtext" ? <p className="font-semibold">{ruleName(r)}</p> : <RuleForm rule={r} />}
            <Link href={ruleHref(r)} className="inline-flex min-h-11 items-center text-[15px] font-semibold">
              {r.kind === "longtext" ? "Read and change it" : "Older values, and change it later"}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
