import type { TextField } from "./speakable";

// Puts text in a box the way typing does, so the screen's own code hears about it.
export function setFieldText(field: TextField, text: string) {
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(field, text);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}
