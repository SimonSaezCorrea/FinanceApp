import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

import { cn } from "@finance/ui/src/shared/lib/cn";

/**
 * The top bar of a list → detail screen on a phone: a 44px back arrow and where it goes,
 * stuck to the top while the screen scrolls (the page container pads 1rem and the page 1.5rem).
 */
export function ScreenBackBar({ to, label }: Readonly<{ to: string; label: string }>) {
  return (
    <div className="sticky top-0 z-10 -mx-4 -mt-6 mb-1 flex h-14 items-center border-b border-border bg-background px-2">
      <Link
        to={to}
        className="flex h-11 items-center gap-1 rounded-lg pl-1 pr-3 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronLeft className="h-6 w-6" aria-hidden />
        {label}
      </Link>
    </div>
  );
}

/**
 * A screen's actions: on a phone, pinned above the tab bar where the thumb is (with a spacer so
 * the content can scroll clear of it); from `sm`, an ordinary row at the foot of the content.
 */
export function ScreenActionBar({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <>
      <div className="order-last h-16 sm:hidden" aria-hidden />
      <div
        className={cn(
          "fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-20 flex gap-2 border-t border-border bg-card px-4 py-3",
          "sm:static sm:z-auto sm:border-0 sm:bg-transparent sm:p-0",
          className,
        )}
      >
        {children}
      </div>
    </>
  );
}
