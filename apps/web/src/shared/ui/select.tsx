import type { SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@finance/ui/src/shared/lib/cn";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options: SelectOption[];
}

/**
 * Native select with our own chevron: the browser's arrow sits flush against the right border and
 * looks different in each browser. `className` sizes and places the control (it goes on the
 * wrapper, so layout classes like `flex-1` or `h-9` keep working); the select fills it.
 */
export function Select({ className, options, ...props }: Readonly<SelectProps>) {
  return (
    <div className={cn("relative h-10 w-full", className)}>
      <select
        className={cn(
          // 16px on phones: iOS Safari zooms into any field under 16px and never zooms back out.
          "h-full w-full appearance-none rounded-md border border-input bg-background pl-3 pr-9 text-base sm:text-sm",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          "disabled:cursor-not-allowed disabled:opacity-50",
        )}
        {...props}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}
