export type ButtonVariant = "primary" | "secondary" | "danger";
/** "sm" for compact row actions in tables; "md" everywhere else. */
export type ButtonSize = "sm" | "md";

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "px-2.5 py-1 text-xs",
  md: "px-3 py-2 text-sm",
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-indigo-600 text-white hover:bg-indigo-700 focus-visible:outline-indigo-600",
  secondary:
    "bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 focus-visible:outline-indigo-600",
  danger:
    "bg-white text-red-600 border border-red-200 hover:bg-red-50 focus-visible:outline-red-600",
};

/** Shared by Button (a real <button>) and LinkButton (a real <a>) so both look identical. */
export function buttonClasses(
  variant: ButtonVariant = "primary",
  extra = "",
  size: ButtonSize = "md",
): string {
  // cursor-pointer: Tailwind v4 leaves buttons on the default arrow cursor.
  return `inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md ${SIZE_CLASSES[size]} font-semibold shadow-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${extra}`;
}
