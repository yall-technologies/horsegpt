import { ButtonLink, buttonClass } from "@core/ui/button";
import { SERVICE_KINDS, SERVICE_LABEL } from "@/components/directory/kinds";
import { mailHref, smsHref, telHref } from "@/lib/directory-core";
import { LoadFailed } from "@/components/social/states";
import { removePro } from "../actions/remove-pro";
import { savePro } from "../actions/save-pro";
import { savedPros, type SavedPro } from "../data/saved-pros";
import { placeText } from "../domain/words";
import { BizForm } from "./biz-form";
import { AreaField, PickField, StateField, TextField } from "./fields";
import { BizFrame, Fold, Quiet, Row } from "./frame";

// The kinds a private list can hold. A tack store or a boarding barn goes under "Other horse business".
const NOT_HERE = new Set(["tack_store", "boarding_barn"]);
const KINDS = SERVICE_KINDS.filter(([k]) => !NOT_HERE.has(k));
const TAP = buttonClass("secondary", "sm");

function ProForm({ p }: { p?: SavedPro }) {
  return (
    <BizForm action={savePro} submit={p ? "Save changes" : "Add to my pros"} hidden={{ id: p?.id }} after={p ? "keep" : "clear"}>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Name" name="name" required maxLength={120} defaultValue={p?.name} />
        <PickField label="What they do" name="kind" options={KINDS} defaultValue={p?.kind ?? "vet"} />
        <TextField label="Business" optional name="business_name" maxLength={120} defaultValue={p?.business_name ?? ""} />
        <TextField label="Phone" optional name="phone" type="tel" defaultValue={p?.phone ?? ""} />
        <TextField label="After hours phone" optional name="after_hours_phone" type="tel" defaultValue={p?.after_hours_phone ?? ""} />
        <TextField label="Email" optional name="email" type="email" defaultValue={p?.email ?? ""} />
        <TextField label="Town" optional name="city" maxLength={80} defaultValue={p?.city ?? ""} />
        <StateField optional defaultValue={p?.state} />
      </div>
      <AreaField label="Notes" optional name="notes" maxLength={2000} defaultValue={p?.notes ?? ""} />
    </BizForm>
  );
}

/** My pros: the vet, the farrier and everybody else, one tap from a call. */
export async function SavedPage() {
  const list = await savedPros();
  return (
    <BizFrame title="My pros" sub="Your own private list. Your vet's numbers also show on your stall cards." back={{ href: "/directory", label: "Find a pro" }}>
      {list.state === "error" ? <LoadFailed what="your pros" href="/directory/saved" /> : list.rows.length === 0 ? <Quiet>Nobody saved yet. Find a pro and tap &ldquo;Save to my pros&rdquo;, or add one below.</Quiet> : (
        <ul className="grid gap-3" aria-label="My pros">
          {list.rows.map((p) => {
            const [call, text, late, mail] = [p.phone && telHref(p.phone), p.phone && smsHref(p.phone), p.after_hours_phone && telHref(p.after_hours_phone), p.email && mailHref(p.email)];
            return (
              <Row key={p.id}>
                <p><strong className="text-[18px] long-text">{p.name}</strong><span className="block text-[15px] text-muted long-text">{[SERVICE_LABEL[p.kind], p.business_name, placeText(p)].filter(Boolean).join(" · ")}</span></p>
                {p.notes && <p className="whitespace-pre-wrap long-text">{p.notes}</p>}
                <div className="flex flex-wrap gap-2">
                  {call && <a href={call} className={TAP}>Call</a>}{text && <a href={text} className={TAP}>Text</a>}{late && <a href={late} className={TAP}>After hours</a>}{mail && <a href={mail} className={TAP}>Email</a>}
                  {p.source && <ButtonLink href={`/profiles/${p.source.slug}`} size="sm" variant="primary">Open page</ButtonLink>}
                </div>
                <Fold title="Change or remove"><ProForm p={p} /><BizForm action={removePro} submit="Remove from my list" sure="Tap again to remove" hidden={{ id: p.id }} variant="ghost" size="sm" /></Fold>
              </Row>
            );
          })}
        </ul>
      )}
      <Fold title="Add somebody yourself" open={list.rows.length === 0}><ProForm /></Fold>
    </BizFrame>
  );
}
