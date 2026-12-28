import { redirect } from "next/navigation";

// Limits that raise an alert are on the alerts page.
export default function Moved() {
  redirect("/admin/alerts");
}
