import { scrubPii } from "@core/ai/pii-scrub";

export function scrubDm(body: string): { text: string; warned: boolean } {
  return scrubPii(body);
}
