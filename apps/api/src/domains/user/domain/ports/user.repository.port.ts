import type { auth } from "@finance/contracts";

import type { User } from "../user.aggregate";

export const USER_REPOSITORY = Symbol("USER_REPOSITORY");

/** Domain-owned port (Adapter, FR-011) — zero Prisma imports. */
export interface UserRepositoryPort {
  findByEmail(email: string): Promise<User | null>;
  /** The RUT (identifierValue), normalized, is now the login credential — this is what
   * `LoginHandler`/`StartPasskeyLoginHandler` resolve an account by. */
  findByIdentifierValue(identifierValue: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  create(plan: {
    email: string;
    name?: string;
    passwordHash: string;
    birthDate: Date;
    /** Optional here (a fixture-only `create()` call outside real registration has no reason
     * to set one) — `RegisterHandler` always supplies both, enforced by
     * `registerRequestSchema`, not by this port's own type. */
    identifierType?: auth.CurrentUser["identifierType"];
    identifierValue?: string | null;
    /** The language the account was created in (spec 031) — absent, the column's default. */
    locale?: auth.CurrentUser["locale"];
  }): Promise<User>;
  /** Persists every profile/preferences/security field this aggregate owns. */
  save(user: User): Promise<void>;
  /** Same as `save`, inside the caller's transaction — for the two MFA flows that must save
   * `User` atomically alongside `MfaRecoveryCode` rows (confirm enrollment, disable). */
  saveWithTx(tx: unknown, user: User): Promise<void>;
  /** Writes ONLY these columns (run-2): a write that loaded the user without a lock (profile,
   * preferences, onboarding, release notes, starting an MFA setup) must never put back the stale
   * security state it read — login and MFA counters, lockouts, the password or the second factor
   * changed meanwhile by a locked write. `tx` runs it inside the caller's transaction. */
  saveFields(user: User, fields: readonly UserWriteField[], tx?: unknown): Promise<void>;
  /** Adds a usage-guide section to `helpSeenSections` (spec 043) in ONE conditional UPDATE
   * (`array_append … WHERE NOT (section = ANY(…))`): repeating it changes nothing, and two
   * concurrent marks of different sections both stay — never read, modify and save the array. */
  addHelpSeen(userId: string, section: string): Promise<void>;
  /** `SELECT ... FOR UPDATE` inside the caller's transaction — a second concurrent call for the
   * SAME id blocks until the first transaction commits, instead of both reading the
   * pre-mutation row and one silently clobbering the other's write. What actually closes the
   * `mfaFailedAttempts += 1` race under concurrent invalid MFA attempts (specs/021, mirrors
   * `debt`'s own `findOneForUpdateWithTx`). */
  findByIdForUpdateWithTx(tx: unknown, id: string): Promise<User | null>;
  /** A linked country's display name (mirrors `accounts`' `institutionName` lookup). */
  countryName(id: string): Promise<string | null>;
  /** Hard-deletes the row itself — every other table's `onDelete: Cascade` on its `userId` FK
   * does the rest. Used only by account deletion when the user opted OUT of keeping their
   * history (`keepHistory: false`); the `keepHistory: true` path never calls this, it calls
   * `saveWithTx` with an already-scrubbed `User` instead. */
  deleteWithTx(tx: unknown, id: string): Promise<void>;
}

/** The user columns a partial save can name (see `saveFields`). */
export type UserWriteField =
  | "name"
  | "countryId"
  | "addressStreet"
  | "addressCity"
  | "addressRegion"
  | "addressPostalCode"
  | "birthDate"
  | "identifierType"
  | "identifierValue"
  | "phone"
  | "preferredCurrency"
  | "locale"
  | "theme"
  | "hideBalances"
  | "extraCurrencies"
  | "budgetAlertThreshold"
  | "mfaSecretEncrypted"
  | "mfaPendingMethod"
  | "mfaPendingSessionId"
  | "mfaPendingAt"
  | "onboardingClosedAt"
  | "releaseNotesSeenVersion";
