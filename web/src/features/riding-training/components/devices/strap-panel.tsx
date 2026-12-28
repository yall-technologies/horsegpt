"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Field, FormNote, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { useHydrated } from "@core/ui/use-hydrated";
import { saveDeviceAction } from "../../actions/device-save";
import type { FormResult } from "../../data/action-shared";
import { HorseField } from "./horse-field";
import { useHeartStrap } from "./use-heart-strap";

const WORDS = { off: "Not connected.", connecting: "Connecting…", on: "Connected. Waiting for a reading.", lost: "The strap dropped out. Check it is on and close by, then try again." };

/** Pair a strap, watch it live, and save it under a name. saved: what I already have, to tell which strap is connected. */
export function StrapPanel({ horses, saved }: { horses: { id: string; name: string }[]; saved: { ref: string; label: string }[] }) {
  const hydrated = useHydrated();
  const { supported, state, bpm, connect, disconnect } = useHeartStrap();
  const [found, setFound] = useState<{ id: string; name: string } | null>(null);
  const [say, setSay] = useState("");
  const [result, action, pending] = useActionState<FormResult, FormData>(saveDeviceAction, null);
  if (!hydrated) return <p className="text-muted">Checking what this browser can do…</p>;
  if (!supported) {
    return (
      <div className="rounded-[14px] border border-line bg-side px-4 py-3">
        <p className="font-semibold">This browser can&rsquo;t connect to a heart-rate strap.</p>
        <p>No iPhone or iPad browser can, and neither can Firefox. Use Chrome on an Android phone or a computer, or bring in a file from your watch or strap app on the <Link href="/ride/log">Log page</Link>.</p>
      </div>
    );
  }
  const pair = async () => {
    setSay("");
    const d = await connect();
    setFound(d);
    if (!d) setSay("Nothing was connected. Put the strap on, turn Bluetooth on, and pick it from the list.");
  };
  const known = saved.find((s) => s.ref === found?.id);
  const live = state === "on" && bpm !== null ? `${bpm} beats a minute` : WORDS[state];
  return (
    <div className="grid gap-3">
      <p className="text-[15px] text-muted">To pair a strap, or to test one you saved, put it on and connect.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="primary" onClick={pair} disabled={state === "connecting"}>Connect a strap</Button>
        {state !== "off" && <Button type="button" onClick={() => { disconnect(); setFound(null); }}>Disconnect</Button>}
      </div>
      <p role="status" aria-live="polite" className="font-semibold">{say || live}</p>
      {found && state !== "off" && (
        <Card>
          <form action={action} className="grid gap-4" key={found.id}>
            <p>{known ? `This is your saved strap, ${known.label}. Save again to rename it.` : "Name this strap to keep it."}</p>
            <input type="hidden" name="kind" value="strap" />
            <input type="hidden" name="ref" value={found.id} />
            <Field label="Name of the strap" htmlFor="strap-name"><TextInput id="strap-name" name="label" required maxLength={60} defaultValue={known?.label ?? found.name} /></Field>
            <HorseField id="strap-horse" horses={horses} />
            <div><Button type="submit" variant="primary" icon="check" disabled={pending}>Save strap</Button></div>
          </form>
        </Card>
      )}
      <FormNote result={result} />
    </div>
  );
}
