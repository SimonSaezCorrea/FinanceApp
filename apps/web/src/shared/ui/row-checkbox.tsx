/**
 * The selection checkbox of every table (Movimientos, Categorías): the browser's own
 * checkbox in the theme's accent, so selecting looks the same everywhere.
 * `indeterminate` is for a header box when only some rows are picked.
 */
export function RowCheckbox({
  checked,
  onChange,
  label,
  indeterminate = false,
}: Readonly<{
  checked: boolean;
  onChange: () => void;
  label: string;
  indeterminate?: boolean;
}>) {
  return (
    <input
      type="checkbox"
      className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
      ref={(el) => {
        if (el) el.indeterminate = indeterminate && !checked;
      }}
      checked={checked}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      aria-label={label}
    />
  );
}
