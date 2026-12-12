/**
 * Day pickers hold a plain `YYYY-MM-DD`; the API wants an instant. A debt's date is the day in
 * the person's own zone (like every other form in the app), so both directions go through the
 * LOCAL calendar — slicing an ISO string would show tomorrow for an evening in Chile.
 */

const pad = (n: number) => String(n).padStart(2, "0");

/** `YYYY-MM-DD` of a date in the local zone. */
export function localDateInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The local day an instant falls on, as `YYYY-MM-DD`. */
export function localDay(iso: string): string {
  return localDateInput(new Date(iso));
}

/** The START of a local day as an instant (ISO). */
export function startOfLocalDay(day: string): string {
  return new Date(`${day}T00:00:00`).toISOString();
}
