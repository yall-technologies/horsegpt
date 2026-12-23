"use client";

export default function RouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-[640px] p-6">
      <div className="rounded-[14px] border border-line bg-card p-6">
        <h2 className="text-[18px] font-semibold text-ink">Unable to load this page</h2>
        <p className="mt-2 text-[14px] text-muted">Something went wrong while loading. Tap below to try again.</p>
        <button
          type="button"
          onClick={reset}
          className="mt-4 min-h-11 rounded-[10px] bg-teal px-4 font-semibold text-white hover:bg-teal-dark"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
