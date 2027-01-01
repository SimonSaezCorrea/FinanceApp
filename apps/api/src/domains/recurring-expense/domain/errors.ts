/**
 * Domain errors: thrown when an invariant is violated — never a generic
 * exception, never a duplicated check in a handler/controller (FR-002).
 * Presentation maps `code` to the identical HTTP status the pre-migration
 * `RecurringService` threw (FR-015): `NotFound` (404) via
 * `NotFoundException`.
 */
export class DomainError extends Error {
  constructor(
    public readonly code: string,
    public readonly httpStatus: 400 | 404 | 409 = 400,
    public readonly field?: string,
  ) {
    super(code);
    this.name = new.target.name;
  }
}

export class RecurringExpenseNotFoundError extends DomainError {
  constructor() {
    super("RECURRING_NOT_FOUND", 404);
  }
}

/** Automatic recording needs an account to record on. */
export class RecurringAutoAccountRequiredError extends DomainError {
  constructor() {
    super("RECURRING_AUTO_ACCOUNT_REQUIRED", 400, "bankAccountId");
  }
}

/** Nothing here converts: the account must hold the series' currency. */
export class RecurringAutoCurrencyMismatchError extends DomainError {
  constructor() {
    super("RECURRING_AUTO_CURRENCY_MISMATCH", 409, "bankAccountId");
  }
}

/** This due date was already taken care of by another run — internal, never answered over HTTP. */
export class OccurrenceAlreadyRecordedError extends DomainError {
  constructor() {
    super("RECURRING_OCCURRENCE_ALREADY_RECORDED", 409);
  }
}

/** A series can't end before its first occurrence. */
export class RecurringEndBeforeStartError extends DomainError {
  constructor() {
    super("RECURRING_END_BEFORE_START", 400, "endDate");
  }
}
