import { contactPicker } from "../domain/contact-picker";

export async function pickContact(phoneOn: boolean): Promise<{ name: string; to: string } | null> {
  const from = contactPicker();
  if (!from) return null;
  try {
    const [card] = await from.select(phoneOn ? ["name", "tel", "email"] : ["name", "email"], { multiple: false });
    const to = (phoneOn ? card?.tel?.[0] : undefined) ?? card?.email?.[0];
    return to ? { name: card?.name?.[0] ?? "", to } : null;
  } catch {
    return null; // closed without picking
  }
}
