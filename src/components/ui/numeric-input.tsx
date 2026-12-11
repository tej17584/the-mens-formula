import * as React from "react";
import { Input } from "@/components/ui/input";
import { formatMoneyInput } from "@/lib/dashboard/product-form-values";

function blurOnWheel(event: React.WheelEvent<HTMLInputElement>) {
  event.currentTarget.blur();
}

type NumericInputBaseProps = Omit<
  React.ComponentProps<"input">,
  "type" | "inputMode"
> & {
  /** Whole numbers only (e.g. stock). Default is decimal prices. */
  integer?: boolean;
  /** Round displayed values to two decimal places. */
  money?: boolean;
};

function moneyDefaultValue(
  money: boolean,
  defaultValue: React.ComponentProps<"input">["defaultValue"],
) {
  if (!money || defaultValue === undefined) return defaultValue;
  if (typeof defaultValue === "number" || typeof defaultValue === "string") {
    return formatMoneyInput(defaultValue);
  }
  return defaultValue;
}

function handleMoneyBlur(
  money: boolean,
  event: React.FocusEvent<HTMLInputElement>,
) {
  if (!money) return;
  const next = formatMoneyInput(event.currentTarget.value);
  if (next) event.currentTarget.value = next;
}

/** Plain `<input>` for dashboard forms that use native field styling. */
export function NumericField({
  integer = false,
  money = false,
  defaultValue,
  onBlur,
  onWheel,
  ...props
}: NumericInputBaseProps) {
  return (
    <input
      type="text"
      inputMode={integer ? "numeric" : "decimal"}
      autoComplete="off"
      defaultValue={moneyDefaultValue(money, defaultValue)}
      onBlur={(event) => {
        handleMoneyBlur(money, event);
        onBlur?.(event);
      }}
      onWheel={(event) => {
        blurOnWheel(event);
        onWheel?.(event);
      }}
      {...props}
    />
  );
}

/** shadcn-styled numeric field (filters, etc.). */
export function NumericInput({
  integer = false,
  onWheel,
  ...props
}: NumericInputBaseProps & React.ComponentProps<typeof Input>) {
  return (
    <Input
      type="text"
      inputMode={integer ? "numeric" : "decimal"}
      autoComplete="off"
      onWheel={(event) => {
        blurOnWheel(event);
        onWheel?.(event);
      }}
      {...props}
    />
  );
}
