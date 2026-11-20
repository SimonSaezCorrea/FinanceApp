export const USER_CONTACT = Symbol("USER_CONTACT");

/** How to reach a person: their name and their CONFIRMED email (null when unconfirmed or none). */
export interface UserContact {
  name: string | null;
  confirmedEmail: string | null;
}

/**
 * Narrow port (specs/042): who wrote a support message, for the team's notice and its reply
 * address. Implemented by the same `PrismaUserRepository`, exported by the leaf
 * `UserDataModule` so other domains read it without importing `UserModule`.
 */
export interface UserContactPort {
  /** `null` when the user doesn't exist (any more). */
  contactOf(userId: string): Promise<UserContact | null>;
}
