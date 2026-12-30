type Findable = { title: string; words: string };
const FEW = 2;
const SHORT = 3;
const SMALL = new Set("the and for with who what when where which how can does did you your our are was this that from about have has get into out one".split(" "));

const wordsOf = (text: string) => new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= SHORT && !SMALL.has(w)));

/** The articles that share at least two real words with the question, best first. Most horse questions match none. */
export function matchArticles<T extends Findable>(question: string, articles: readonly T[], most = FEW): T[] {
  const asked = [...wordsOf(question)];
  return articles
    .map((article) => {
      const known = wordsOf(`${article.title} ${article.words}`);
      return { article, hits: asked.filter((w) => known.has(w)).length };
    })
    .filter((m) => m.hits >= FEW)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, most)
    .map((m) => m.article);
}
