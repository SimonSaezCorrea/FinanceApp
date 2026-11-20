import type { ReactNode } from "react";

import { ChevronDown } from "lucide-react";

import { cn } from "@finance/ui/src/shared/lib/cn";

/** A native select dressed as the filters' pill (native: the OS picker on a phone). */
export function PillSelect({
  value,
  onChange,
  children,
  disabled,
  label,
  className,
}: Readonly<{
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  disabled?: boolean;
  /** The select's accessible name: its first option is a value ("Todas…"), not a label. */
  label: string;
  className?: string;
}>) {
  return (
    <div className={cn("relative", className)}>
      <select
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full appearance-none rounded-md border bg-card py-0 pl-3 pr-8 text-base hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
    </div>
  );
}
