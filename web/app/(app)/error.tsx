"use client";
export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="error-box grid gap-3">
      <p className="font-semibold">This page didn’t load.</p>
      <p>It may be a weak signal or a problem on our side. Try again; if it keeps happening, tell the person who invited you.</p>
      <button className="btn btn-primary justify-self-start" onClick={reset}>Try again</button>
    </div>
  );
}
