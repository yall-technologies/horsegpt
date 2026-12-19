// The error type the stand-in answers with (status, code, message, details).
// ---------------------------------------------------------------- the data API (PostgREST subset)
export class ApiError extends Error {
  constructor(status, code, message, details = null) { super(message); this.status = status; this.code = code; this.details = details; }
}
