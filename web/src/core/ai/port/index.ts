// LLMProviderPort door (server-only: adapters hold keys).
import "server-only";
export { makeProvider, ProviderRefused } from "./make-provider";
export { capabilitiesSchema, type Capabilities } from "./capabilities";
export { fitsContext } from "./fits-context";
export type { LLMProviderPort, ProviderConfig, ProviderKind, BillingSource, ChatModel, EmbeddingModel, ModelSpec } from "./types";
