// Invites and Affiliates: the ONLY door other apps and screens may use (Mini-App Boundary Law).
// Invite-only sign-up: every invite is tracked and the invite is the referral record (Kinnon, Dec 15).
// Its two Supabase server functions stay where the Supabase tools need them: web/supabase/functions/invite-mailer
// and web/supabase/functions/commission-events.
// Import this file only from server code (pages, layouts, server components): it carries server-only loaders.
// Client components inside this app import their neighbours directly.
export { InvitePage } from "./components/invite-page";
export { InviteMaker } from "./components/invite-maker";
export { SendInvite } from "./components/send-invite";
export { makeInvite } from "./actions/make-invite";
export { markSent } from "./actions/mark-sent";
export { revokeInvite } from "./actions/revoke-invite";
export { getInvitePreview } from "./services/get-invite-preview";
export { inviteMessage } from "./domain/invite-message";
export type { InviteState, InvitePreview } from "./domain/types";
