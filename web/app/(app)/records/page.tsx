import { redirect } from "next/navigation";

// No list at /records: each horse's record opens from My horses.
export default function Page() {
  redirect("/horses");
}
