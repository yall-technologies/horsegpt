import { Button } from "@/components/ui";

export function SaveBox({ saving, error, offline, onSave, later, onAdd }: {
  saving: boolean; error: string | null; offline: boolean; onSave: () => void;
  later: { label: string; id: string | null }[]; onAdd: (id: string) => void;
}) {
  return (
    <div className="grid gap-3">
      <h2 className="text-[20px]">Looks right?</h2>
      {error && <p role="alert" className="error-box">{error}</p>}
      <Button variant="primary" icon="check" onClick={onSave} disabled={saving || offline} className="w-full">
        {saving ? "Saving…" : "Save my profile"}
      </Button>
      <p className="text-[14.5px] text-muted">{offline ? "No signal right now. Save when you're back online." : "You can change any of this later on your profile."}</p>
      {later.length > 0 && (
        <div className="mt-4">
          <h3 className="font-bold">Add later, if you like</h3>
          <p className="text-[14.5px] text-muted">You skipped these or we didn&rsquo;t ask yet. HorseGPT won&rsquo;t ask again today.</p>
          <ul className="mt-2">
            {later.map((r) => (
              <li key={r.label} className="flex min-h-14 items-center justify-between gap-3 border-b border-line py-1.5">
                <span className="long-text">{r.label}</span>
                {r.id ? (
                  <Button variant="secondary" size="sm" onClick={() => onAdd(r.id!)} aria-label={`Add ${r.label}`}>Add</Button>
                ) : (
                  <span className="text-[14px] text-muted">After saving</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
