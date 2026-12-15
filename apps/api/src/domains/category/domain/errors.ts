/**
 * Domain errors for the `category` domain — thrown when a request body names a
 * category that can't be used, or a person's own category breaks a rule (specs/044).
 */
export class DomainError extends Error {
  constructor(
    public readonly code: string,
    public readonly httpStatus: 400 | 403 | 404 | 409 = 400,
    public readonly field?: string,
  ) {
    super(code);
    this.name = new.target.name;
  }
}

/** The id names no category the person can see. 400, not 404: the resource being
 * written is the movement/plan/series, and it is one of its fields that is wrong. */
export class CategoryNotFoundError extends DomainError {
  constructor() {
    super("CATEGORY_NOT_FOUND", 400, "categoryId");
  }
}

/** A real category, but not one the user may pick here: a system one, or one of
 * the other movement type (an income category on an expense). */
export class CategoryNotAllowedError extends DomainError {
  constructor() {
    super("CATEGORY_NOT_ALLOWED", 400, "categoryId");
  }
}

/** `/categories/:id` names no category of the caller's (or a catalogue one — those
 * can't be edited either, and look the same from outside). */
export class OwnCategoryNotFoundError extends DomainError {
  constructor() {
    super("CATEGORY_NOT_FOUND", 404);
  }
}

/** Same normalized name as another of their categories or a catalogue one. */
export class CategoryNameTakenError extends DomainError {
  constructor() {
    super("CATEGORY_NAME_TAKEN", 409, "name");
  }
}

export class CategoryLimitReachedError extends DomainError {
  constructor() {
    super("CATEGORY_LIMIT_REACHED", 409);
  }
}

/** The new type would leave a movement/plan/series with a category of the wrong type. */
export class CategoryKindInUseError extends DomainError {
  constructor() {
    super("CATEGORY_KIND_IN_USE", 409, "kind");
  }
}

/** The replacement chosen for a deleted category can't take what it used. */
export class CategoryReplacementInvalidError extends DomainError {
  constructor() {
    super("CATEGORY_NOT_ALLOWED", 400, "replaceWith");
  }
}
