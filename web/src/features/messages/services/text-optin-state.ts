import "server-only";
import { pageRows } from "./page-call";

// Whether I asked this page to text me, and the consent words I agree to (horsegpt.text_optin_state).
export type TextOptinState = { texts_on: boolean; consent_text: string | null };

export const textOptinState = (page: string) => pageRows<TextOptinState>("text_optin_state", page);
