import { useState } from "react";

import { ApiRequestError } from "@finance/client";
import type { transactions } from "@finance/contracts";

interface PendingQuestion {
  questions: transactions.StatementQuestion[];
  /** Sends the same write again, now with the answers. */
  resend: (answers: transactions.StatementAnswers) => void;
}

/** The questions an API refusal carries; empty for any other error. */
export function statementQuestionsOf(error: unknown): transactions.StatementQuestion[] {
  if (!(error instanceof ApiRequestError) || error.code !== "STATEMENT_ANSWER_REQUIRED") return [];
  const questions = error.details?.questions;
  return Array.isArray(questions) ? (questions as transactions.StatementQuestion[]) : [];
}

/**
 * A movement that touches a closed statement is refused until the person says whether the bank
 * charged it there (spec 045). `ask` takes the error of the write: true when it was that question,
 * which `StatementQuestionDialog` then shows; nothing was saved, so closing it loses nothing.
 */
export function useStatementQuestion() {
  const [pending, setPending] = useState<PendingQuestion | null>(null);

  function ask(error: unknown, resend: PendingQuestion["resend"]): boolean {
    const questions = statementQuestionsOf(error);
    if (questions.length === 0) return false;
    setPending({ questions, resend });
    return true;
  }

  return { pending, ask, close: () => setPending(null) };
}
