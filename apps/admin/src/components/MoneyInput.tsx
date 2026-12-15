import { STORE_CURRENCY } from "@kiranabar/validation";
import { inputClass } from "../lib/ui";

/**
 * A price field with the store currency fixed inside it ("PKR | 1500").
 * The currency is shown, not typed: the value is just the amount, which is
 * what the API's price validation accepts.
 */
export function MoneyInput({
  id,
  value,
  onChange,
  placeholder,
  required,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  const currencyId = `${id}-currency`;
  return (
    <div className="relative">
      <span
        id={currencyId}
        className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-gray-500"
      >
        {STORE_CURRENCY}
      </span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
        aria-describedby={currencyId}
        className={`${inputClass} pl-12`}
      />
    </div>
  );
}
