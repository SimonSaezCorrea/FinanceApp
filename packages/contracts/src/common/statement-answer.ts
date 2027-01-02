import { z } from "zod";

import { moneyString } from "./money";
import { rowId } from "./row-id";

/**
 * Spec 045: a movement dated inside a statement that is already closed — did the bank charge it
 * there, or does it go in the next one? The API can't know, so it answers
 * `409 STATEMENT_ANSWER_REQUIRED` with these questions and the client sends the answers back.
 */
export const statementQuestionSchema = z.object({
  statementId: rowId,
  accountId: rowId,
  periodStart: z.string(),
  closedAt: z.string(),
  currency: z.string(),
  /** JOIN: it can go here or in the next one. CHANGE: it is already here, so changing it only
   * makes sense if the bank's payment was different too. */
  kind: z.enum(["JOIN", "CHANGE"]),
  /** UNPAID: closed, nothing paid yet. FULL: paid in full, so the payment changes with it. SHORT:
   * paid for less, so what was carried to the next statement changes. IMPORTED: came in as paid,
   * with no payment of the app's own. */
  settled: z.enum(["UNPAID", "FULL", "SHORT", "IMPORTED"]),
  /** In a currency other than the account's: what left the source account doesn't change. */
  foreign: z.boolean(),
  currentTotal: moneyString,
  /** The total with the movement in it — what the API will apply, or refuse. */
  newTotal: moneyString,
  /** Why it can't go in this statement (an error code), or null. */
  blocked: z.string().nullable(),
});
export type StatementQuestion = z.infer<typeof statementQuestionSchema>;

export const statementAnswersSchema = z
  .array(
    z.object({
      statementId: rowId,
      include: z.boolean(),
      /** The `newTotal` the person was shown: if it isn't that any more, nothing is changed. */
      expectedTotal: moneyString,
    }),
  )
  .max(200);
export type StatementAnswers = z.infer<typeof statementAnswersSchema>;
