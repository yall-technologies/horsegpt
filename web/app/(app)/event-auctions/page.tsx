import { redirect } from "next/navigation";

// Event auctions were folded into the one auction system (/auctions, Wave 4).
export default function Page() {
  redirect("/auctions");
}
