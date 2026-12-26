import { Button, ConfirmButton } from "@core/ui";
import { Notice } from "@/components/market/bits";
import { answerStillForSale } from "../actions/mine-answer";
import { AdActForm } from "./ad-act-form";
import { Box } from "./section";

const DONE: Record<string, string> = { yes: "Thanks. Buyers see it is still for sale.", sold: "Marked sold. Congratulations.", down: "The ad is taken down." };

/** The "Is this still for sale?" question at the top of My ads, opened from a notice (?ask=). */
export function MineStillForSale({ ad, asked, done }: { ad: { id: string; title: string; status: string } | undefined; asked: boolean; done: string | undefined }) {
  if (done && DONE[done]) return <Notice>{DONE[done]}</Notice>;
  if (!asked) return null;
  if (!ad || ad.status !== "active") return <Notice tone="gold">That ad isn&rsquo;t up any more.</Notice>;
  return (
    <section aria-labelledby="still-h">
      <Box>
        <h2 id="still-h" className="text-[19px]">Is this still for sale?</h2>
        <p className="font-semibold long-text" data-no-translate>{ad.title}</p>
        <AdActForm action={answerStillForSale} className="grid gap-2">
          <input type="hidden" name="listing" value={ad.id} />
          <Button type="submit" name="answer" value="yes" variant="primary">Yes, it is</Button>
          <ConfirmButton className="btn btn-secondary" name="answer" value="sold" label="Sold" confirmLabel="Yes, it sold" />
          <ConfirmButton className="btn btn-ghost" name="answer" value="down" label="Take it down" confirmLabel="Yes, take it down" />
        </AdActForm>
      </Box>
    </section>
  );
}
