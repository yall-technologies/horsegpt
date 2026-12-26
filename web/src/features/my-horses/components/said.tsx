/** What a form answered: good news quietly, a problem as an alert. */
export function Said({ s }: { s: { ok: boolean; message: string } | null }) {
  return s ? <p role={s.ok ? "status" : "alert"} className={s.ok ? "notice" : "error-box"}>{s.message}</p> : null;
}
