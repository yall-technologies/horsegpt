import type { AccountTest } from "@core/ai/pool/test-account";

const WORDS: Readonly<Record<Exclude<AccountTest["result"], "ok">, string>> = {
  no_credits: "The account is out of credits or needs a paid plan.",
  key_refused: "The account refused the key. Save a new key and test again.",
  model_missing: "The account doesn't have that model.",
  timed_out: "No answer in time.",
  busy: "The account is taking too many requests right now. Try again in a minute.",
  provider_down: "The service answered with an error of its own. Try again later.",
  failed: "It couldn't be reached, or the answer made no sense. Check the address.",
  address_refused: "That address isn't allowed: it must be https and on the public internet.",
  cloud_off: "Not asked: this counts as cloud, and Cloud AI is off in Switches.",
};

/** What the Test connection button says. */
export function testWords({ result, ms }: AccountTest): { ok: boolean; words: string } {
  return result === "ok" ? { ok: true, words: `It works. It answered in ${ms.toLocaleString("en-US")} ms.` } : { ok: false, words: WORDS[result] };
}
