import type { AutoPaySettings, BillingSettingsProps } from "../billing-settings.entity";

export const BILLING_SETTINGS_REPOSITORY = Symbol("BILLING_SETTINGS_REPOSITORY");

/** Port for the `billing-settings` table only (Adapter, FR-011). */
export interface BillingSettingsRepositoryPort {
  findByAccount(accountId: string): Promise<BillingSettingsProps | null>;
  listByAccounts(
    accountIds: string[],
  ): Promise<(BillingSettingsProps & { accountId: string; autoPay: AutoPaySettings | null })[]>;
  /** Spec 045: turns the automatic payment on (or changes its source), or off with null. */
  setAutoPay(accountId: string, autoPay: AutoPaySettings | null): Promise<void>;
  /** Every card that pays itself, of every user: what the scheduled job goes through. */
  listAutoPay(): Promise<(AutoPaySettings & { accountId: string; userId: string })[]>;
  upsert(accountId: string, settings: Partial<BillingSettingsProps>): Promise<void>;
  /** Same write inside a caller-provided Prisma transaction. */
  upsertWithTx(
    tx: unknown,
    accountId: string,
    settings: Partial<BillingSettingsProps>,
  ): Promise<void>;
}
