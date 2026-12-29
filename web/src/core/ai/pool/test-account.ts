import "server-only";
import { embed, generateText } from "ai";
import { liveNumbers, liveText } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { makeProvider, ProviderRefused } from "../port";
import { recordUsage } from "../usage";
import { keyVerdict, type KeyVerdict } from "./key-check";
import { isOwnHost, isOwnModel } from "./own-computer";

const MS = 1000;
export type AccountTest = { result: KeyVerdict | "cloud_off" | "address_refused"; ms: number };
type Seat = { label: string; base_url: string; runs_on: "own" | "cloud"; model: string; key: string; embeds: boolean; timeoutMs?: number };

/** Admin "Test connection": one tiny real question to one model on one account, with the wait Admin set for it.
 *  Answers with a safe word and the time it took, never the provider's own words. Doesn't rest or wake the account.
 *  Asks nothing of a cloud account while the Cloud AI switch is off. */
export async function testAccount(s: Seat): Promise<AccountTest> {
  const [hosts, models, cloudOn, { ai_whole_reply_seconds: wait }] = await Promise.all([
    liveText("ai_own_hosts"), liveText("ai_own_models"), readLiveFlag("cloud_ai"), liveNumbers(["ai_whole_reply_seconds"] as const)]);
  const own = s.runs_on === "own" && isOwnHost(s.base_url, hosts) && isOwnModel(s.model, models);
  if (!own && !cloudOn) return { result: "cloud_off", ms: 0 };
  const t0 = Date.now();
  const abortSignal = AbortSignal.timeout(s.timeoutMs ?? wait * MS);
  const say = async (result: AccountTest["result"], tokens: { inputTokens?: number; outputTokens?: number } = {}): Promise<AccountTest> => {
    const ms = Date.now() - t0;
    if (result !== "address_refused") await recordUsage({ provider: s.label, model: s.model, route: "test", job: "test", ...tokens, ms, outcome: result === "ok" ? "ok" : "failed" });
    return { result, ms };
  };
  try {
    const p = await makeProvider({ kind: "openai-compat", apiKey: s.key, baseUrl: s.base_url, label: s.label, billing: "platform" });
    if (s.embeds) {
      const r = await embed({ model: p.embeddingModel(s.model), value: "ok", maxRetries: 0, abortSignal });
      return await say("ok", { inputTokens: r.usage.tokens });
    }
    const r = await generateText({ model: p.chatModel(s.model), prompt: "Reply with the word ok.", maxRetries: 0, abortSignal });
    return await say("ok", { inputTokens: r.totalUsage.inputTokens, outputTokens: r.totalUsage.outputTokens });
  } catch (e) {
    return say(e instanceof ProviderRefused ? "address_refused" : keyVerdict(e));
  }
}
