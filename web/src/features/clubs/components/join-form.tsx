import { DeskForm } from "@core/desk/desk-form";
import { PickField, TextField } from "@core/desk/fields";
import { Part } from "@core/desk/bits";
import { ButtonLink } from "@core/ui/button";
import { joinClub } from "../actions/join-club";
import type { Club } from "../data/club";
import { myKids, myStanding } from "../data/roster";

export async function JoinForm({ club }: { club: Club }) {
  const [{ riding, inGroup }, kids] = await Promise.all([myStanding(club.id, club.me), myKids()]);
  if (!inGroup) return club.slug ? <ButtonLink href={`/groups/${club.slug}`} variant="secondary" className="justify-self-start">Join the group to add a rider</ButtonLink> : null;
  const who = [...(riding ? [] : [{ code: "self", name: "Me" }]), ...kids.map((k) => ({ code: k.child_id, name: k.first_name }))];
  return (
    <Part id="join" title="Add a rider">
      {who.length > 0 && (
        <DeskForm action={joinClub} submit="Ask to join" hidden={{ group: club.id }}>
          <PickField name="who" label="Who is riding" choices={who} required />
          <TextField name="school" label="School" max={120} />
          <TextField name="grade" label="Grade" max={20} />
        </DeskForm>
      )}
      <ButtonLink href="/parent/kids" variant="secondary" className="justify-self-start">Add a child to My kids</ButtonLink>
    </Part>
  );
}
