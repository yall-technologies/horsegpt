import { buttonClass } from "@core/ui/button";
import { postPart } from "../actions/post-part";
import { myPeople } from "../data/people";
import { QuickForm } from "./quick-form";

/** For the host: asks somebody they know to talk on the live or help with its chat. */
export async function LiveGuests({ post }: { post: string }) {
  const people = await myPeople();
  if (!people.rows.length) return null;
  return (
    <details>
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Ask a guest or a helper</summary>
      <QuickForm action={postPart} hidden={{ post }} className="gap-2">
        <label htmlFor="live-person" className="text-[15px]">Somebody you follow or who follows you</label>
        <select id="live-person" name="person" required defaultValue="" className="input min-h-12"><option value="" disabled>Pick a person</option>{people.rows.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}</select>
        <div className="flex flex-wrap gap-2"><button type="submit" name="what" value="ask_speaker" className={buttonClass("primary", "sm")}>Ask to talk</button><button type="submit" name="what" value="ask_moderator" className={buttonClass("secondary", "sm")}>Ask to help with the chat</button><button type="submit" name="what" value="out" className={buttonClass("secondary", "sm")}>Take them off</button></div>
      </QuickForm>
    </details>
  );
}
