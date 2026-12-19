import { Card } from "@core/ui";
import { myHorsesAdminAction } from "../../actions/admin-action";

type Label = { label: string; aliases: string[] };
type Props = { list: string; wordKey: string; lang: string; back: string; en?: Label; other?: Label };

// One list word: its English label and its label in the second language, each saved on its own.
export function WordRow({ list, wordKey, lang, back, en, other }: Props) {
  const form = (language: string, now: Label | undefined) => {
    const id = `w-${wordKey}-${language}`;
    return (
      <form action={myHorsesAdminAction} className="grid gap-2">
        <input type="hidden" name="back" value={back} /><input type="hidden" name="tool" value="word" />
        <input type="hidden" name="list" value={list} /><input type="hidden" name="key" value={wordKey} /><input type="hidden" name="language" value={language} />
        <div className="grid gap-1"><label htmlFor={`${id}-l`} className="font-semibold">{language === "en" ? "English" : `Language ${language}`}{now ? "" : " (missing)"}</label>
          <input id={`${id}-l`} name="label" required maxLength={80} defaultValue={now?.label ?? ""} className="input min-h-12" /></div>
        <div className="grid gap-1"><label htmlFor={`${id}-a`}>Other ways to say it (commas)</label>
          <input id={`${id}-a`} name="aliases" defaultValue={(now?.aliases ?? []).join(", ")} className="input min-h-12" /></div>
        <button type="submit" className="btn btn-secondary min-h-11 justify-self-start">Save {language}</button>
      </form>
    );
  };
  return (
    <Card className="grid gap-3">
      <h3 className="text-[17px]">{en?.label ?? wordKey} <span className="text-[14px] font-normal text-muted">({wordKey})</span></h3>
      <div className="grid gap-4 sm:grid-cols-2">{form("en", en)}{form(lang, other)}</div>
    </Card>
  );
}
