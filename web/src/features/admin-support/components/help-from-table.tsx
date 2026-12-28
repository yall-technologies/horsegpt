import { helpWords } from "@core/help";
import { ErrorState } from "@core/ui/error-state";
import { groupName, HELP_GROUP_NAMES } from "../domain/help-article";
import { helpList } from "../server/help-articles";
import { HelpBody } from "./help-body";
import { HelpCenter } from "./help-center";

// The help articles staff keep. Readable signed out.
export async function HelpFromTable() {
  const res = await helpList();
  if (res.state !== "ok" || res.rows.length === 0) {
    return <ErrorState title="Help articles didn't load"
      body={<p>Reload the page to try again, or email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.</p>} />;
  }
  const articles = res.rows.map((r) => ({
    id: r.slug, group: groupName(r.area), title: r.title, words: `${r.search_words} ${helpWords(r.body)}`,
    body: <HelpBody body={r.body} />,
  }));
  return <HelpCenter articles={articles} groups={HELP_GROUP_NAMES} />;
}
