// Why a payout came back, in words a member can act on. Codes are Stripe's payout failure codes and the banks' own return codes.
export type PayoutReason = { why: string; next: string };

const FIX = "Send support the right account first, then send it again.";
const BANK = "Call your bank, or give support a different account, then send it again.";
const LATER = "Nothing is wrong on your side. Send it again.";

const CLOSED = { why: "The bank says this account is closed.", next: FIX };
const NOT_FOUND = { why: "The bank couldn't find this account.", next: FIX };
const BLOCKED = { why: "The bank has this account frozen or blocked.", next: BANK };
const NAME = { why: "The name on the account doesn't match yours.", next: FIX };
const CURRENCY = { why: "This account can't take US dollars.", next: FIX };
const REFUSED = { why: "The bank turned the payment away.", next: BANK };
const OURS = { why: "The payment couldn't be sent from our side.", next: LATER };
const WALLET = { why: "The wallet didn't accept the payment.", next: "Check the wallet address with support, then send it again." };

const REASONS: Readonly<Record<string, PayoutReason>> = {
  account_closed: CLOSED, R02: CLOSED,
  no_account: NOT_FOUND, invalid_account_number: NOT_FOUND, R03: NOT_FOUND, R04: NOT_FOUND,
  account_frozen: BLOCKED, bank_account_restricted: BLOCKED, R16: BLOCKED,
  incorrect_account_holder_name: NAME, bank_ownership_changed: NAME,
  invalid_currency: CURRENCY,
  declined: REFUSED, debit_not_authorized: REFUSED, R20: REFUSED, R29: REFUSED,
  could_not_process: OURS, insufficient_funds: OURS, R01: OURS,
  wallet_rejected: WALLET, invalid_address: WALLET,
};
const UNKNOWN: PayoutReason = { why: "The bank or wallet didn't say why.", next: "Send it again. If it fails twice, write to support." };

export function payoutReason(code: string | null): PayoutReason {
  return (code && Object.hasOwn(REASONS, code) && REASONS[code]) || UNKNOWN;
}
