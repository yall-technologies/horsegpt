import { redirect } from "next/navigation";

// No list at /person: people pages are found on Find people.
export default function Page() {
  redirect("/people");
}
