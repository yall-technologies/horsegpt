const STEPS = [
  { title: "Film it", body: "Film from the middle of the end wall or the stands, with both timer eyes in view." },
  { title: "Mark the line", body: "Tap the timer line at the start and at the finish. The video gives you the time." },
  { title: "Save it", body: "Pick the horse and who sees the run. It stays here to watch and compare." },
];

/** What to do when there are no runs yet. */
export function HomeFirst() {
  return (
    <section aria-labelledby="first" className="mb-8">
      <h2 id="first" className="mb-3 text-[19px]">Your first run</h2>
      <ol className="grid gap-3 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="grid content-start gap-1 rounded-[16px] border border-line bg-card p-4">
            <span className="font-bold">{i + 1}. {s.title}</span>
            <span className="text-[15px] text-muted">{s.body}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
