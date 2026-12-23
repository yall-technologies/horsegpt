export default function CommandCenterLoading() {
  return (
    <div className="mx-auto max-w-[1200px] p-6" role="status" aria-live="polite">
      <div className="h-8 w-64 animate-pulse rounded-[10px] bg-soft" />
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <div className="h-32 animate-pulse rounded-[14px] border border-line bg-card" />
        <div className="h-32 animate-pulse rounded-[14px] border border-line bg-card" />
        <div className="h-32 animate-pulse rounded-[14px] border border-line bg-card" />
      </div>
    </div>
  );
}
