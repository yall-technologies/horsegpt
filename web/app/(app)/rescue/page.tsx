import { redirect } from "next/navigation";

// Horses that need a home already have their screen; the rescue office, retired horses and help sit under this address.
export default function RescueIndex() { redirect("/community/rescue"); }
