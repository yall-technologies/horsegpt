export default function RouteLoading() {
  return (
    <div className="mx-auto max-w-[960px] p-6" role="status" aria-live="polite">
      <div className="h-7 w-48 animate-pulse rounded-[10px] bg-soft" />
      <div className="mt-4 h-36 animate-pulse rounded-[14px] border border-line bg-card" />
    </div>
  );
}
