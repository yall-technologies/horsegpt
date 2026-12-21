import type { BackEndPanel, Capability } from "@core/access";
import type { EventName } from "@core/events";
import type { StoreIdentity } from "./store";

// The shape every mini-app's manifest.ts follows. Facts about code only; live values stay in the database.
export type AppStatus = "rebuilt" | "moving" | "legacy";
export type AiToolRisk = "read" | "navigate" | "safe_write" | "high_risk_write";
export type AiToolDecl = string | { readonly name: string; readonly risk: AiToolRisk };
export type AppManifest = {
  readonly id: string;
  readonly name: string;
  readonly status: AppStatus;
  /** Tables, views and database functions this app owns. No other app may use them except through this app's doors. */
  readonly owns: readonly string[];
  /** Tables and functions owned by another app (or not yet assigned) that this app still uses directly: debt to pay down. */
  readonly reads: readonly string[];
  /** Addresses served by thin wrappers in web/app that point only at this app. */
  readonly routes: readonly string[];
  /** AI tools this app offers the chat (names from the AI tool registry). */
  readonly aiTools: readonly AiToolDecl[];
  /** Switch keys (horsegpt.feature_flags / system_settings) that can turn this app or its parts off without a deploy. */
  readonly switches: readonly string[];
  /** Event names from core/events this app sends and listens to. */
  readonly emits: readonly EventName[];
  readonly consumes: readonly EventName[];
  /** Graph contract: node types this app writes, reads, events it emits, and pathway keys it may fire. */
  readonly ownedNodeTypes: readonly string[];
  readonly consumedNodeTypes: readonly string[];
  readonly emittedEvents: readonly string[];
  readonly graphPathways: readonly string[];
  /** App Store name, pin and age rating; comes from features/catalog.ts (one home: scripts/blueprint/store.py). */
  readonly store: StoreIdentity;
  /** What staff can be allowed to do in this app. Which roles hold each one is database data, edited and logged. */
  readonly capabilities: readonly Capability[];
  /** Panels this app plugs into Admin Studio, a workspace back end or Partner Studio. */
  readonly panels: readonly BackEndPanel[];
};
