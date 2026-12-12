/** Anything with a display label, so the helper serves picker options and tests alike. */
interface Labelled {
  label: string;
}

/**
 * Alphabetical by label in the given language, ignoring case and accents
 * ("Ahorro" before "Árbol", "Educación" before "Entretención"). A copy is
 * returned; the input is untouched.
 */
export function sortByLabel<T extends Labelled>(items: readonly T[], language: string): T[] {
  const collator = new Intl.Collator(language, { sensitivity: "base", numeric: true });
  return [...items].sort((a, b) => collator.compare(a.label, b.label));
}
