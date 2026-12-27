/** Files the phone already sent to storage, as the form names them. */
export function uploadedFiles(f: FormData): { path: string; name: string; mime: string; size: number }[] {
  const names = f.getAll("file_name").map(String), mimes = f.getAll("file_mime").map(String), sizes = f.getAll("file_size").map(Number);
  return f.getAll("file_path").map((path, i) => ({ path: String(path), name: names[i] || "File", mime: mimes[i] || "application/octet-stream", size: sizes[i] || 0 }));
}
