"use client";
export default function StatusError({ reset }: { reset: () => void }) {
  return (
    <main id="main" className="mx-auto grid max-w-3xl justify-items-start gap-4 px-4 py-8">
      <h1>We can&rsquo;t check HorseGPT right now</h1>
      <p>That usually means something is wrong on our side. Try again in a minute.</p>
      <button type="button" className="btn btn-primary" onClick={() => reset()}>Try again</button>
    </main>
  );
}
