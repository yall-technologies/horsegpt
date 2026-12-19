import { MESSAGES } from "../domain/people";

// The one-line result after a People form posts and comes back with ?msg=...
export function Flash({ msg }: { msg?: string }) {
  const m = msg ? MESSAGES[msg] : undefined;
  if (!m) return null;
  return m.error
    ? <p role="alert" className="error-box">{m.text}</p>
    : <p role="status" className="notice">{m.text}</p>;
}
