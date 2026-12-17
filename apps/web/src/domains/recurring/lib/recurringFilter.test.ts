import { describe, expect, it } from "vitest";

import type { recurring } from "@finance/contracts";

import { recurringMatches } from "./recurringFilter";

const make = (label: string, frequency: recurring.RecurrenceFrequency) =>
  ({ label, frequency }) as recurring.RecurringExpense;

describe("recurringMatches", () => {
  const spotify = make("Spotify", "MONTHLY");
  const rent = make("Arriendo", "MONTHLY");
  const insurance = make("Seguro", "YEARLY");

  it("lets everything through with no query and no periodicity", () => {
    const match = recurringMatches("  ", "ALL");
    expect([spotify, rent, insurance].filter(match)).toHaveLength(3);
  });

  it("searches the name without caring about case", () => {
    expect([spotify, rent].filter(recurringMatches("SPOT", "ALL"))).toEqual([spotify]);
  });

  it("filters by periodicity and combines it with the search", () => {
    expect([spotify, rent, insurance].filter(recurringMatches("", "YEARLY"))).toEqual([insurance]);
    expect([spotify, rent, insurance].filter(recurringMatches("seg", "MONTHLY"))).toEqual([]);
  });
});
