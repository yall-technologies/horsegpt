import { redirect } from "next/navigation";

// No list at /print: the barn feed sheet is the main printout.
export default function Page() {
  redirect("/print/barn-feed");
}
