/**
 * Domain errors of support messages (specs/042). The API answers `code` with `httpStatus` (and
 * `details` when the client needs a fact to act on); the web maps the code to `errors.<CODE>`.
 */
export class DomainError extends Error {
  constructor(
    public readonly code: string,
    public readonly httpStatus: 400 | 404 | 409 | 429 = 400,
    public readonly field?: string,
  ) {
    super(code);
    this.name = new.target.name;
  }
}

/** Unknown, already deleted, or not the caller's (never 403: Principle II). */
export class SupportMessageNotFoundError extends DomainError {
  constructor() {
    super("SUPPORT_MESSAGE_NOT_FOUND", 404);
  }
}

/** The person already sent the daily maximum (FR-010). Carries when they may write again. */
export class SupportMessageLimitError extends DomainError {
  readonly details: { retryAt: string };
  constructor(retryAt: Date) {
    super("SUPPORT_MESSAGE_LIMIT_REACHED", 429);
    this.details = { retryAt: retryAt.toISOString() };
  }
}
