import { redirect } from "next/navigation";

// Every switch and setting is on one page now.
export default function Moved() {
  redirect("/admin/settings");
}
