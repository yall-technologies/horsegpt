/** Role and refund limit, shared by the add form and each person's change form. */
export function StaffFields({ id, role = "helper", refundCents = null }: { id: string; role?: string; refundCents?: number | null }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="field">
        <label htmlFor={`${id}-role`}>Role</label>
        <select id={`${id}-role`} name="role" className="input min-h-11" defaultValue={role}>
          <option value="helper">helper</option>
          <option value="owner">Owner</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${id}-refund`}>Refund limit in dollars</label>
        <input id={`${id}-refund`} name="refund" className="input min-h-11" inputMode="decimal" maxLength={14}
          defaultValue={refundCents == null ? "" : (refundCents / 100).toFixed(2)} aria-describedby={`${id}-refund-hint`} />
        <span id={`${id}-refund-hint`} className="hint">For helpers. Leave empty for the usual limit. An Owner has no limit.</span>
      </div>
    </div>
  );
}
