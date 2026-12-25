// The path a new member takes, in order: invite opened, account started and made, claim started and finished,
// invite sent on, back on another day. Read as one funnel in PostHog. Counts only: no name, number, email or member ID.
export const MEMBER_EVENTS = [
  "invite_opened",    // a /join link shown; outcome says if it could be used
  "signup_started",   // the join form sent
  "signup_finished",  // the first setup screen after the account was made
  "claim_started",    // a horse, page, business or profile claim pressed; kind says which
  "claim_finished",   // that claim saved or sent to staff
  "invite_sent",      // a member's own invite emailed, copied, texted or shared
  "member_return",    // signed in again on a later day, counted once a day per device
] as const;
