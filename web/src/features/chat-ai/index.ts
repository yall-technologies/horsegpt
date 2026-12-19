// AI Chat: public door, safe to import anywhere (also from screens that run on the phone).
// Server-only parts (the chat stream, AI actions, wiki writes, pages) are in server.ts.
export { ChatHistory, type ChatSummary } from "./components/chat-history";
export { PageHelper } from "./components/page-helper";
export { FactStatus, FactTrust } from "./components/wiki-trust";
export { ResolveForm } from "./components/wiki-resolve-form";
export { chatHref, pickPrompts, type HelperPrompt } from "./domain/helper-pick";
export { QUESTION_BY_KEY, fillName, whenToDate, type Effect } from "./domain/helper-questions";
export { day, fieldLabel, host, wikiHref } from "./domain/wiki-core";
export { pickId } from "./domain/chat-shortcuts-core";
export { manifest } from "./manifest";
