import type { ReactNode } from "react";

/**
 * `cards`: on phones the rows become stacked cards instead of a table to
 * scroll sideways -- the header row is hidden and each `Td` with a `label`
 * shows it beside its value. Rows are marked `data-card` by `Tr card`.
 */
export function Table({ children, cards = false }: { children: ReactNode; cards?: boolean }) {
  return (
    <div
      className={`overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm ${
        cards
          ? "max-sm:overflow-visible max-sm:border-0 max-sm:bg-transparent max-sm:shadow-none"
          : ""
      }`}
    >
      <table
        className={`min-w-full divide-y divide-gray-200 ${
          cards
            ? "max-sm:block max-sm:divide-y-0 max-sm:[&_tbody]:block max-sm:[&_tbody]:space-y-3 max-sm:[&_tbody]:divide-y-0 max-sm:[&_tbody]:bg-transparent max-sm:[&_thead]:hidden"
            : ""
        }`}
      >
        {children}
      </table>
    </div>
  );
}

export function TableHead({ children }: { children: ReactNode }) {
  return <thead className="bg-gray-50">{children}</thead>;
}

export function TableBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-gray-100 bg-white">{children}</tbody>;
}

export function Th({ children }: { children?: ReactNode }) {
  return (
    <th
      scope="col"
      className="px-4 py-3 text-left text-xs font-semibold tracking-wide text-gray-500 uppercase"
    >
      {children}
    </th>
  );
}

/** `label`: the column's name, shown beside the value when the row is a card on a phone. */
export function Td({
  children,
  className = "",
  label,
}: {
  children?: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <td
      data-label={label}
      className={`px-4 py-3 text-sm whitespace-nowrap text-gray-700 ${
        label
          ? "max-sm:flex max-sm:items-center max-sm:justify-between max-sm:gap-4 max-sm:before:text-xs max-sm:before:font-medium max-sm:before:text-gray-500 max-sm:before:content-[attr(data-label)]"
          : ""
      } ${className}`}
    >
      {label ? (
        // On a card: the label on the left, the value (one line or more) on the right.
        <div className="max-sm:min-w-0 max-sm:text-right max-sm:[&>*]:justify-end">{children}</div>
      ) : (
        children
      )}
    </td>
  );
}

export function Tr({ children, card = false }: { children: ReactNode; card?: boolean }) {
  return card ? (
    <tr
      data-card
      className="hover:bg-gray-50 max-sm:block max-sm:rounded-lg max-sm:border max-sm:border-gray-200 max-sm:bg-white max-sm:py-2 max-sm:shadow-sm max-sm:[&>td:not([data-label])]:block max-sm:[&>td]:px-4 max-sm:[&>td]:py-1.5 max-sm:[&>td]:whitespace-normal"
    >
      {children}
    </tr>
  ) : (
    <tr className="hover:bg-gray-50">{children}</tr>
  );
}
