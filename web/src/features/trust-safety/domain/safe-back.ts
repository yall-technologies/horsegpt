// Only same-site paths, so a form can't send someone elsewhere. Pure.
export function safeBack(path: unknown, fallback = "/profiles") {
  const s = String(path ?? "");
  return /^\/(?!\/)[A-Za-z0-9/_.-]*$/.test(s) ? s : fallback;
}
