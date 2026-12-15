import Link from "next/link";

export function EmptyState({ title, body, action }: { title: string; body: string; action?: { label: string; href: string } }) {
  return (
    <div className="panel p-6 text-center grid gap-3 justify-items-center">
      <h2 className="text-lg">{title}</h2>
      <p className="text-muted max-w-prose">{body}</p>
      {action && <Link className="btn btn-primary" href={action.href}>{action.label}</Link>}
    </div>
  );
}

export function ErrorBox({ title, body }: { title: string; body: string }) {
  return (
    <div role="alert" className="error-box">
      <p className="font-semibold">{title}</p>
      <p>{body}</p>
    </div>
  );
}

export function LoadingRows({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="grid gap-2">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 rounded-lg bg-sand" aria-hidden="true" />
      ))}
      <p className="text-muted">{label}</p>
    </div>
  );
}
