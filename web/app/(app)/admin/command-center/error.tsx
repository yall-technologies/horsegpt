"use client";

export default function CommandCenterError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-[640px] p-6">
      <div className="rounded-[14px] border border-line bg-card p-6">
        <h2 className="text-[18px] font-semibold text-ink">Command Center temporarily unavailable</h2>
        <p className="mt-2 text-[14px] text-muted">
          Could not load live telemetry right now. Tap below to retry.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-4 min-h-11 rounded-[10px] bg-teal px-4 font-semibold text-white hover:bg-teal-dark"
        >
          Retry
        </button>
      </div>
    </div>
  );
}
