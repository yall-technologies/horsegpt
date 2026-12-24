"use client";
import { useState } from "react";
import { Button } from "@core/ui";
import { joinWaitlist } from "../actions/join-waitlist";

export function WaitlistForm() {
  const [done, setDone] = useState<string | null>(null);
  return (
    <form className="grid gap-3" action={async (f) => { setDone(await joinWaitlist(f)); }}>
      <label className="field">
        <span>Email or cell number</span>
        <input className="input min-h-12" name="contact" autoComplete="email" maxLength={200} required />
      </label>
      <Button type="submit" variant="primary">Join the waitlist</Button>
      {done && <p role="status">{done}</p>}
    </form>
  );
}
