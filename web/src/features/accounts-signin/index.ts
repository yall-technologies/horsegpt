// Accounts and Sign-in: public door, safe to import anywhere (also from screens that run on the phone).
// Server-only parts (pages, account loaders, the sign-in callback) are in server.ts.
export * from "./domain/phone";
export * from "./domain/join-code";
export * from "./domain/providers";
export * from "./domain/safe-next";
export * from "./domain/tester-gate";
export * from "./domain/training-scrub";
export * from "./config/redirect-allowlist";
export type { ActionResult } from "./domain/settings-actions-shared";
export type { FeedResult } from "./domain/feed-actions-shared";
export { signOut } from "./actions/sign-out";
export { saveUnitsAction } from "./actions/save-units-action";
export { saveBarnAction } from "./actions/save-barn-action";
export { createFeedAction } from "./actions/create-feed-action";
export { revokeFeedAction } from "./actions/revoke-feed-action";
export { checkFaceId } from "./components/face-id-browser";
export { ProfileForm } from "./components/profile-form";
export { manifest } from "./manifest";
export { ROLE_INFO } from "./config/setup-choices";
