// What the Yalls Cash screens read. Times stay as the database's own text: turning them into a Date drops the last digits and
// "Show older" would then skip or repeat a line.
export type CashOpen = {
  set_up: boolean; balance_cents: number; balance_at: string | null; waiting_cents: number; ready_cents: number; money_on: boolean;
  old_enough: boolean; send_age: number; request_max_cents: number; send_max_cents: number; split_people: number;
  request_days: number; note_letters: number; notice: string | null;
};
export type CashWaiting = {
  id: string; split_id: string | null; split_total: number | null; mine: boolean; name: string; handle: string | null; cents: number;
  note: string | null; state: string; at: string; ends_at: string; remind_at: string;
};
export type CashLine = {
  id: string; kind: "sent" | "got" | "asked" | "was_asked" | "earned"; name: string; handle: string | null; cents: number;
  note: string | null; state: string; at: string;
};
export type CashPerson = { handle: string; name: string; can_ask: string; can_send: string };
export type CashState = { error?: string; done?: string };
export type PickedPerson = { handle: string; name: string; place: string };
