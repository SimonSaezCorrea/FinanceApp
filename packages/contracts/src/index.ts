/**
 * @finance/contracts — single source of truth for the API↔frontend contract.
 * zod schemas + inferred TS types, consumed by both apps (FR-005, FR-009).
 * One module per business domain is added here during the US2 migration.
 */
export * from "./common/errors";
export * from "./common/row-id";
export * as auth from "./auth/index";
export * as accounts from "./accounts/index";
export * as transactions from "./transactions/index";
export * as installments from "./installments/index";
export * as debts from "./debts/index";
export * as recurring from "./recurring/index";
export * as savings from "./savings/index";
export * as imports from "./import/index";
export * as wallet from "./wallet/index";
export * as reference from "./reference/index";
export * as idempotency from "./idempotency/index";
export * as exchangeRates from "./exchange-rates/index";
export * as customFields from "./custom-fields/index";
export * as movementTemplates from "./movement-templates/index";
export * as support from "./support/index";

export { API_BASE_PATH, API_VERSION } from "./http";
