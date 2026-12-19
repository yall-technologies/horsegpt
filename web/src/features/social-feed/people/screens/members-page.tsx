import { redirect } from "next/navigation";

// No list at /members: members are found on Find people.
export function MembersScreen() {
  redirect("/people");
}
