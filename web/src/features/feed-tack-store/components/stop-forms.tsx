"use client";
import { useState } from "react";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { PickSpot } from "@core/map/pick-spot";
import type { Corner } from "@core/map/shape";
import { Button } from "@core/ui";
import { uploadShopPhoto } from "@features/marketplace";
import { addStop } from "../actions/add-stop";
import { finishStop } from "../actions/finish-stop";
import { missStop } from "../actions/miss-stop";
import { FIELD } from "../config/limits";

/** Left where the buyer wanted it, with a photo if there is signal to send one. */
export function DoneForm({ stop, userId }: { stop: string; userId: string }) {
  const [proof, setProof] = useState(""), [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const send = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); setNote("");
    const path = await uploadShopPhoto(userId, file, 0);
    setBusy(false); setProof(path ?? "");
    setNote(path ? "Photo ready." : "The photo didn't upload. Try again, or finish without it.");
  };
  return (
    <ActionForm action={finishStop} submit="Delivered" hidden={{ stop, proof }}>
      <Field label="Photo of where you left it" htmlFor={`proof-${stop}`} hint="Only you and the buyer can see it."><input id={`proof-${stop}`} type="file" accept="image/*" capture="environment" className="min-h-12 w-full min-w-0 max-w-full" onChange={(e) => void send(e.target.files?.[0])} /></Field>
      <p role="status" className="text-[15px] font-semibold">{busy ? "Sending the photo…" : note}</p>
      <Field label="Note to the buyer" htmlFor={`dnote-${stop}`}><TextArea id={`dnote-${stop}`} name="note" maxLength={FIELD.long} placeholder="Stacked by the feed room door" /></Field>
    </ActionForm>
  );
}
export const MissedForm = ({ stop }: { stop: string }) => (
  <ActionForm action={missStop} submit="Couldn't deliver" variant="secondary" hidden={{ stop }}>
    <Field label="Why not" htmlFor={`why-${stop}`} hint="The buyer sees this."><TextInput id={`why-${stop}`} name="why" required maxLength={FIELD.address} placeholder="The gate was locked" /></Field>
  </ActionForm>
);
/** Puts an order on the day. The map spot is a help for driving, not a must. */
export function AddStop({ shop, order, day, near }: { shop: string; order: string; day: string; near: Corner[] }) {
  const [map, setMap] = useState(false);
  return (
    <ActionForm action={addStop} submit="Put it on this day" hidden={{ shop, order, day }}
      extraButtons={!map && <Button type="button" variant="ghost" icon="pin" onClick={() => setMap(true)}>Mark it on a map</Button>}>
      {map && <PickSpot near={near} label="Map to mark where this order goes" />}
    </ActionForm>
  );
}
