import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Segmented } from "../../../shared/ui/segmented";
import type { FrequencyFilter } from "../lib/recurringFilter";
import { FREQUENCY_ORDER } from "../lib/recurringMetrics";

interface Props {
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly frequency: FrequencyFilter;
  readonly onFrequencyChange: (frequency: FrequencyFilter) => void;
}

/** Search + periodicity: the same toolbar above the wide table and the phone/tablet list. */
export function RecurringFilters({ query, onQueryChange, frequency, onFrequencyChange }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="relative min-w-[220px] flex-1 sm:max-w-xs">
        <span className="sr-only">{t("recurring.table.search")}</span>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={t("recurring.table.search")}
          className="h-10 w-full rounded-md border border-input bg-card pl-9 pr-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
        />
      </label>
      <div className="max-w-full overflow-x-auto">
        <Segmented<FrequencyFilter>
          aria-label={t("recurring.table.frequency")}
          variant="neutral"
          value={frequency}
          onChange={onFrequencyChange}
          options={[
            { value: "ALL", label: t("recurring.table.all") },
            ...FREQUENCY_ORDER.map((f) => ({ value: f, label: t(`recurring.groups.${f}`) })),
          ]}
        />
      </div>
    </div>
  );
}
