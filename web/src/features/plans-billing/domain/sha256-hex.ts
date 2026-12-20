// SHA-256 of a text as lowercase hex (used to record exactly which renewal wording a member agreed to).
const BARE_16 = 16;
export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(BARE_16).padStart(2, "0")).join("");
}
