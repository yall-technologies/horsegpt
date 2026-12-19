import type { EventName } from "@core/events";

// The shape every mini-app's manifest.ts follows. Facts about code only; live values stay in the database.
export type AppStatus = "rebuilt" | "moving" | "legacy";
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
  readonly aiTools: readonly string[];
  /** Switch keys (horsegpt.feature_flags / system_settings) that can turn this app or its parts off without a deploy. */
  readonly switches: readonly string[];
  /** Event names from core/events this app sends and listens to. */
  readonly emits: readonly EventName[];
  readonly consumes: readonly EventName[];
};
