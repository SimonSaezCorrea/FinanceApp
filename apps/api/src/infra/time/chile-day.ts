import { chileDay } from "../../domains/exchange-rate/domain/exchange-rate.entity";

/** Today's calendar day in Chile, as its midnight in UTC — how a day is stored and compared. */
export function todayInChile(now: Date): Date {
  return new Date(`${chileDay(now)}T00:00:00.000Z`);
}
