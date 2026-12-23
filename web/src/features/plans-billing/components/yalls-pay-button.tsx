"use client";
import { Button } from "@core/ui";

// 1-tap Yalls Pay checkout. The parent supplies the Idempotency-Key so retries stay safe.
export function YallsPayButton({
  label = "Yalls Pay",
  disabled,
  onPay,
}: {
  label?: string;
  disabled?: boolean;
  onPay: () => void;
}) {
  return (
    <Button type="button" variant="primary" disabled={disabled} onClick={onPay}>
      {label}
    </Button>
  );
}
