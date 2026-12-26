"use client";
import { useActionState, useRef } from "react";
import type { CashState } from "../domain/cash-types";

const NO_SIGNAL = "We couldn't tell if that went through. Check your signal and tap again: it won't be sent twice.";

/** Runs a money form. The same form tapped twice carries the same key, so nobody is asked or paid twice; any change makes a new key. */
export function useCashForm(action: (s: CashState, form: FormData) => Promise<CashState>) {
  const sent = useRef({ text: "", key: "" });
  return useActionState<CashState, FormData>(async (state, form) => {
    const text = JSON.stringify([...form.entries()].filter(([name]) => !name.startsWith("$")));
    if (sent.current.text !== text) sent.current = { text, key: crypto.randomUUID() };
    form.set("key", sent.current.key);
    return action(state, form).catch(() => ({ error: NO_SIGNAL }));
  }, {});
}
