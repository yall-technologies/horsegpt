import { CopyButton } from "@core/ui/copy-button";

export function WatchAddress({ title, help, address, copy }: { title: string; help: string; address: string; copy: string }) {
  return (
    <div className="grid gap-2">
      <h3 className="text-[17px]">{title}</h3>
      <p className="text-[15px] text-muted">{help}</p>
      <p className="break-all rounded-[12px] border border-line bg-side px-3 py-2 text-[15px] select-all">{address}</p>
      <CopyButton text={address} label={copy} />
    </div>
  );
}
