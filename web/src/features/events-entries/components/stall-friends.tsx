import { cache } from "react";
import { Field, Select } from "@/components/care/fields";
import { readRows } from "../data/call";

type StallFriend = { user_id: string; name: string; stalls: string | null };
const friendsWithStalls = cache(async (event: string) => (await readRows<StallFriend>("event_stall_friends", { p_event: event })).rows);

/** Friends with a stall at this show. */
export async function StallFriends({ event }: { event: string }) {
  const friends = await friendsWithStalls(event);
  if (!friends.length) return null;
  return (
    <div className="grid gap-1">
      <h3>Friends with a stall here</h3>
      <ul className="grid gap-1">{friends.map((f) => <li key={f.user_id} className="rounded-[12px] bg-side px-4 py-2.5 long-text">{f.name}{f.stalls ? ` · stall ${f.stalls}` : ""}</li>)}</ul>
    </div>
  );
}

/** A choice in the stall form. The name goes in front of the note the office reads. */
export async function StableNear({ event, people = [] }: { event: string; people?: { user_id: string; name: string }[] }) {
  const choices = [...new Map([...people, ...(await friendsWithStalls(event))].map((p) => [p.user_id, p.name]))];
  if (!choices.length) return null;
  return (
    <Field label="Stable me near (optional)" htmlFor="st-near">
      <Select id="st-near" name="near" defaultValue=""><option value="">No one in particular</option>{choices.map(([id, name]) => <option key={id} value={name}>{name}</option>)}</Select>
    </Field>
  );
}
