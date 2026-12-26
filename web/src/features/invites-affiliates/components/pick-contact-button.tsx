"use client";
import { useSyncExternalStore } from "react";
import { Button } from "@core/ui";
import { contactPicker } from "../domain/contact-picker";
import { pickContact } from "../services/pick-contact";

const hasPicker = () => contactPicker() !== null;
const never = () => () => {};

export function PickContactButton({ phoneOn, onPick }: { phoneOn: boolean; onPick: (c: { name: string; to: string }) => void }) {
  const can = useSyncExternalStore(never, hasPicker, () => false);
  if (!can) return null;
  return (
    <Button size="sm" icon="user" className="justify-self-start"
      onClick={async () => { const c = await pickContact(phoneOn); if (c) onPick(c); }}>Pick from my contacts</Button>
  );
}
