import type { Metadata } from "next";
import { Badge, ErrorState, PageHeader } from "@core/ui";
import { sloLine, type SloLine } from "../domain/slo-words";
import { listSloRules } from "../server/read-lane5";
import { readSlo } from "../server/read-slo";
import { requireStudioAdmin } from "../server/require-studio-admin";

export const sloMetadata: Metadata = { title: "Speed and uptime" };

function State({ on, over }: { on: boolean; over: SloLine["over"] }) {
  if (!on) return <Badge>Off</Badge>;
  if (over === null) return <Badge>Not measured</Badge>;
  return over ? <Badge tone="danger">Needs a look</Badge> : <Badge tone="ok">Fine</Badge>;
}

export async function SloPage() {
  await requireStudioAdmin();
  const [rules, readings] = await Promise.all([listSloRules(), readSlo()]);
  return (
    <>
      <PageHeader title="Speed and uptime" sub="Each limit, and what it reads right now. Reload the page for a new reading." />
      {rules.state !== "ok" ? <ErrorState title="The limits didn't load" body="Reload the page to try again." /> : (
        <ul className="grid gap-2">
          {rules.rows.map((rule) => {
            const line = sloLine(rule, readings);
            return (
              <li key={rule.rule_key} className="rounded-[12px] border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{rule.label}</p>
                  <State on={rule.enabled} over={line.over} />
                </div>
                <p className="mt-1">{line.reading}</p>
                {line.limit ? <p className="mt-1 text-[14px] text-muted">{line.limit}</p> : null}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-[14px] text-muted">How fast pages open isn&rsquo;t measured here yet, and nothing outside the app checks that the site is up.</p>
    </>
  );
}
