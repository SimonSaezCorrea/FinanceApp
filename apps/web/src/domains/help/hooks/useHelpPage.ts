import { useQuery } from "@tanstack/react-query";

import type { HelpSectionId } from "@finance/help";
import { loadHelpPage } from "@finance/help/lazy";
import type { HelpLanguage } from "@finance/help/render";

/** One guide page, shared by the article, its contents rail and the preview (same query key). */
export function useHelpPage(section: HelpSectionId, lang: HelpLanguage) {
  return useQuery({
    queryKey: ["help-page", section, lang],
    queryFn: () => loadHelpPage(section, lang),
    staleTime: Infinity,
  });
}
