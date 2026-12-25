import { Badge } from "@core/ui";
import { listAiChecks } from "../services/list-ai-checks";
import { Section, when } from "./bits";

/** Is the AI answering? One line for each account in use, from the last look. */
export async function AiChecks() {
  const { rows, state } = await listAiChecks();
  const allDown = rows.length > 0 && rows.every((r) => r.result !== "ok");
  return (
    <Section id="answering" title="Is the AI answering?" sub="Every account in use is asked one tiny question on a timer. Admins get a notice when one stops and when it works again. How often is on Settings, under AI accounts.">
      {state !== "ok" ? <p role="alert" className="error-box">This list didn&rsquo;t load. Reload the page.</p>
        : rows.length === 0 ? <p className="text-muted">No look has been taken yet, so this isn&rsquo;t known.</p>
        : <>
          {allDown && <p role="alert" className="error-box">No AI account answers. Members get no AI answers until one works.</p>}
          <ul className="grid gap-2">
            {rows.map((r) => (
              <li key={r.ref} className="grid gap-1 rounded-[12px] border border-line bg-card p-4">
                <p className="flex flex-wrap items-center gap-2 font-semibold">{r.label} <Badge tone={r.result === "ok" ? "ok" : "danger"}>{r.result === "ok" ? "Answering" : "Not answering"}</Badge></p>
                {r.result !== "ok" && <p className="text-[15px]">{r.why}</p>}
                <p className="text-[14px] text-muted">{r.down_since ? `Down since ${when(r.down_since)}. ` : ""}Last look {when(r.checked_at)}</p>
              </li>
            ))}
          </ul>
        </>}
    </Section>
  );
}
