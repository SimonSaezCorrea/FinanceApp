import type { recurring } from "@finance/contracts";

export type FrequencyFilter = "ALL" | recurring.RecurrenceFrequency;

/** Name search (case-insensitive) plus periodicity: what the toolbar of every layout applies. */
export function recurringMatches(
  query: string,
  frequency: FrequencyFilter,
): (r: recurring.RecurringExpense) => boolean {
  const q = query.trim().toLowerCase();
  return (r) =>
    (frequency === "ALL" || r.frequency === frequency) &&
    (q === "" || r.label.toLowerCase().includes(q));
}
