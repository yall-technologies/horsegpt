// Where a saved fact came from: the web page it was read on, else HorseGPT's own page for that horse, person or event.
// Without one the AI has no number to cite, and it borrows the number of some other page.
export type FactPlace = { subject: string; url: string | null; title: string | null; checked: string; app_path: string | null };

export function factSource(f: FactPlace): { label: string; href: string } | null {
  if (f.url) return { label: `${f.title || f.url} (saved ${f.checked})`, href: f.url };
  if (f.app_path?.startsWith("/") && !f.app_path.startsWith("//")) return { label: `${f.subject}, HorseGPT records`, href: f.app_path };
  return null;
}
