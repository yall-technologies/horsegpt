// Every mini-app, read from its own manifest (typed, checked by tsc and scripts/manifest_check.py).
// The one list the app shell, admin switches, the AI tool router and coding AIs read. Never hand-copy it elsewhere.
import type { AppManifest } from "@core/manifest";
import { manifest as accounts_signin } from "./accounts-signin";
import { manifest as admin_support } from "./admin-support";
import { manifest as app_shell } from "./app-shell";
import { manifest as chat_ai } from "./chat-ai";
import { manifest as invites_affiliates } from "./invites-affiliates";
import { manifest as plans_billing } from "./plans-billing";
import { manifest as trust_safety } from "./trust-safety";
import { manifest as uploads_documents } from "./uploads-documents";

export const APPS: readonly AppManifest[] = [accounts_signin, admin_support, app_shell, chat_ai, invites_affiliates, plans_billing, trust_safety, uploads_documents];
