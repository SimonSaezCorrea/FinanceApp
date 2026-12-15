import { createElement } from "react";

import { categoryIcon } from "../lib/categoryIcons";

interface CategoryIconProps {
  /** A catalogue code (`reference.Category.code`) — domain views resolve a
   * movement's `categoryId` through `domains/reference`'s `CategoryIcon`. */
  code: string | null | undefined;
  /** A person’s own category: the icon key they chose (wins over `code`). */
  iconKey?: string | null;
  className?: string;
}

/**
 * Renders the Lucide icon for a category code.
 *
 * Exists so consumers don't do `const Icon = categoryIcon(code, iconKey)` inside their own
 * render: assigning a component to a local during render is what
 * `react-hooks/static-components` flags, and it also defeats memoization on the
 * element tree. The lookup itself stays in `lib/categoryIcons.ts` (unit-tested).
 */
export function CategoryCodeIcon({ code, iconKey, className }: Readonly<CategoryIconProps>) {
  // `createElement` rather than `<Icon />` from a local: binding a component to a
  // variable during render is exactly what `react-hooks/static-components`
  // forbids, and the lookup can't be hoisted since it depends on a prop.
  return createElement(categoryIcon(code, iconKey), { className, "aria-hidden": true });
}
