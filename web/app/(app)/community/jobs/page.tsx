import { redirect } from "next/navigation";

// Job E's /jobs replaces this page.
export default function Page() {
  redirect("/jobs");
}
