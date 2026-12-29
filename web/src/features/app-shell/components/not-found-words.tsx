import Link from "next/link";

/** What a page that isn't there says, inside the app and outside it. */
export function NotFoundWords() {
  return (
    <>
      <h1>Page not found</h1>
      <p>This page doesn’t exist, or you don’t have access to it.</p>
      <Link href="/" className="btn btn-primary justify-self-start">Go to HorseGPT</Link>
    </>
  );
}
