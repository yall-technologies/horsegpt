import { redirect } from "next/navigation";

// No list at /records: each horse's record opens from My horses.
export function RecordsIndexPage() {
  redirect("/horses");
}
