import Link from "next/link";
import { PublicPage } from "@/components/public-page";
export default function NotFound() {
  return (
    <PublicPage className="mx-auto max-w-md px-4 py-10 grid gap-4">
      <h1>Page not found</h1>
      <p>This page doesn’t exist, or you don’t have access to it.</p>
      <Link href="/" className="btn btn-primary justify-self-start">Go to HorseGPT</Link>
    </PublicPage>
  );
}
