import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// Lesson text (simple Markdown, never raw HTML). Headings start at level 2 because the page title is the h1.
const components: Components = {
  h1: ({ children }) => <h2>{children}</h2>,
  h2: ({ children }) => <h2>{children}</h2>,
  h3: ({ children }) => <h3>{children}</h3>,
  a({ href, children }) {
    const outside = !!href && /^https?:\/\//.test(href);
    if (href && !outside && !href.startsWith("/")) return <>{children}</>;
    return <a href={href} target={outside ? "_blank" : undefined} rel={outside ? "noopener noreferrer" : undefined}>{children}</a>;
  },
  img: () => null,
};

export function LessonBody({ text }: { text: string }) {
  return (
    <div className="prose-answer text-[17px] leading-8">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{text}</ReactMarkdown>
    </div>
  );
}
