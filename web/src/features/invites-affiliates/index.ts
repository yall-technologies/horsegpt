// Invites and Affiliates: public door, safe to import anywhere (also from screens that run on the phone).
// Server-only parts (the page, the invite preview) are in server.ts. Invite-only sign-up: every invite is tracked
// and the invite is the referral record (Kinnon, Dec 15). Its two Supabase server functions stay where the
// Supabase tools need them: web/supabase/functions/invite-mailer and web/supabase/functions/commission-events.
export { InviteMaker } from "./components/invite-maker";
export { SendInvite } from "./components/send-invite";
export { makeInvite } from "./actions/make-invite";
export { markSent } from "./actions/mark-sent";
export { revokeInvite } from "./actions/revoke-invite";
export { inviteMessage } from "./domain/invite-message";
export type { InviteState, InvitePreview } from "./domain/types";
export { manifest } from "./manifest";
