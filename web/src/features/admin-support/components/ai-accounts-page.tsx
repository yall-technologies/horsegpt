import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@core/ui";
import { Section } from "./bits";
import { listAiPool } from "../services/list-ai-pool";
import { aiJobsNow } from "../services/ai-jobs-now";
import { AiAccountForm } from "./ai-account-form";
import { AiModelAdder } from "./ai-model-adder";
import { AiAccountTest } from "./ai-account-test";
import { AiPresetForm } from "./ai-preset-form";

export const aiAccountsMetadata: Metadata = { title: "AI accounts" };

/** Admin AI accounts: the presets members pick, the models behind each, and the accounts that serve them, each any address that speaks the OpenAI-style protocol. */
export async function AiAccountsPage() {
  const { pool, error } = await listAiPool();
  const now = error ? null : await aiJobsNow(pool);
  const acct = new Map(pool.accounts.map((a) => [a.id, a]));
  const linkOf = (slug: string, model: string) => pool.links.find((l) => l.preset_slug === slug && l.model_id === model);
  const choices = (slug: string) => pool.models.map((m) => ({
    id: m.id, name: `${m.model_id} on ${acct.get(m.account_id)?.label ?? "?"}${m.enabled ? "" : " (off)"}`,
    priority: linkOf(slug, m.id)?.priority ?? null, timeout: linkOf(slug, m.id)?.timeout_ms ?? null,
  }));
  return (
    <>
      <PageHeader title="AI accounts" sub="Members only ever see the preset names. Each answer tries the lowest priority number first; accounts at the same number split requests by share of traffic. An account that fails cools down for the time set on Settings, then gets traffic again." />
      <p className="mb-4">Pick which AI does each job in <Link href="/admin/settings#ai-jobs" className="font-semibold text-teal underline">Settings, AI jobs</Link>. Turn cloud AI on or off in <Link href="/admin/switches" className="font-semibold text-teal underline">Switches</Link>, under cloud_ai.</p>
      {now && now.stopped.length > 0 && <div role="status" className="notice mb-4">
        <p className="font-semibold">No AI can do these jobs right now:</p>
        <ul className="list-disc pl-5">{now.stopped.map((job) => <li key={job}>{job}</li>)}</ul>
        <p>Members read that the AI isn&apos;t available. Uploaded papers wait, saved.</p>
      </div>}
      {now && now.asCloud.length > 0 && <div role="status" className="notice mb-4">
        <p>These models count as cloud, because the model or its address isn&apos;t in the lists of our own in Settings, AI jobs:</p>
        <p className="long-text">{now.asCloud.join(", ")}</p>
      </div>}
      {error && <p role="alert" className="error-box">{error}</p>}
      {!error && <>
        {pool.presets.map((p) => (
          <Section key={p.slug} id={`preset-${p.slug}`} title={`${p.member_label}${p.enabled ? "" : " (off)"}`}>
            <div className="rounded-[12px] border border-line p-4"><AiPresetForm preset={p} choices={choices(p.slug)} /></div>
          </Section>
        ))}
        {pool.accounts.map((a) => (
          <Section key={a.id} id={`account-${a.id}`} title={`${a.label}: ${a.state}`}>
            {a.last_error && <p className="text-[14px] text-muted long-text">Last error: {a.last_error}</p>}
            <div className="grid gap-4 rounded-[12px] border border-line p-4">
              <AiAccountForm row={a} />
              <p className="text-[15px]">Models: {pool.models.filter((m) => m.account_id === a.id).map((m) => m.model_id).join(", ") || "none yet"}</p>
              <AiAccountTest account={a.id} label={a.label} models={pool.models.filter((m) => m.account_id === a.id).map((m) => ({ id: m.id, name: m.model_id }))} />
              <AiModelAdder account={a.id} have={pool.models.filter((m) => m.account_id === a.id).map((m) => m.model_id)} />
            </div>
          </Section>
        ))}
        <Section id="account-new" title="Add an account">
          <div className="rounded-[12px] border border-line p-4"><AiAccountForm row={null} /></div>
        </Section>
      </>}
    </>
  );
}
