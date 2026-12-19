// What a Messages form action answers: an error line (the typed text is kept so Retry is one tap), or done with an
// optional result line (for example how many followers an update reached).
export type FormState = { error?: string; done?: boolean; text?: string; note?: string };
