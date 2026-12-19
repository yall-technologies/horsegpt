// A link that opens the phone's texting app with these numbers filled in (comma-separated works on iPhone and Android).
export const smsHref = (phones: string[]): string => `sms:${phones.map((p) => p.replace(/[^0-9+]/g, "")).join(",")}`;
