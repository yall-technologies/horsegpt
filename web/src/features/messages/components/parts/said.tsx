import type { FormResult } from "../../domain/form-result";

/** What happened after a form was sent, in words. */
export function Said({ r }: { r: FormResult }) {
  if (r.error) return <p role="alert" className="error-box">{r.error}</p>;
  return r.said ? <p role="status" className="notice">{r.said}</p> : null;
}
