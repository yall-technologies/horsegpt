import "server-only";
import { saveDbFacts } from "./save-db-facts";
import { type DbFact } from "../domain/wiki-db-core";
import { type ToolSet } from "@core/ai/sdk-types";
import { RegistryUnavailable } from "@/lib/registry";
import type { Citation } from "../domain/chat-types";
import type { Action, ToolCtx, WikiCtx } from "../domain/tool-ctx";
import { toolsRegistry } from "./tools-registry";
import { toolsAppRecords } from "./tools-app-records";
import { toolsResults } from "./tools-results";
import { toolsResearch } from "./tools-research";
import { toolsHowto } from "./tools-howto";
import type { Sb } from "../domain/tool-ctx";
import { citer } from "../domain/source-numbers";
import { shortcutTools } from "./shortcut-tools";
import { resultRecordTools } from "@features/results-standings/server";
import { racePickTools } from "@features/racing-fan/server";

export type { Action, WikiCtx };

export function buildTools(sb: Sb, citations: Citation[], actions: Action[], wiki?: WikiCtx): ToolSet {
  const cite = citer(citations);
  // Horse wiki: facts read from our own results database are saved too (after the answer), so the wiki keeps growing.
  const keep = (facts: DbFact[]) => { if (wiki && facts.length) wiki.background.push(saveDbFacts(facts)); };
  const registryError = (e: unknown) => ({
    error: e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now.",
    next: "Look for it with web_search before you answer. Only say it could not be found after that.",
  });

  const ctx: ToolCtx = { sb, cite, keep, registryError, actions, wiki, citations };
  return {
    ...shortcutTools(sb, actions),
    ...toolsRegistry(ctx),
    ...toolsAppRecords(ctx),
    ...toolsResults(ctx),
    ...resultRecordTools(cite),
    ...racePickTools(cite),
    ...toolsResearch(ctx),
    ...toolsHowto(ctx),
  };
}
