import { imports, reference, type customFields as customFieldsContract } from "@finance/contracts";

import type { TemplateRefs } from "./buildTemplate";
import {
  matchCategory,
  normalize,
  parseAmount,
  parseDate,
  type Cell,
  type CategoryCandidate,
} from "./importParsing";
import type { Labelers, TemplateCellRow, TemplateSheetsRead } from "./readTemplate";
import { tempRowId } from "./tempRowId";
import { customColumnKey, fieldsForSheet, parseCustomCell } from "./templateCustomFields";
import { FIXED_LISTS, TEMPLATE_SHEETS, cardLabel, valueKey, type ListKey } from "./templateSpec";

type Sheet = imports.TemplateSheetKey;

/** A problem found in the browser, before anything is sent. `code` maps to
 * `import.template.issues.<code>`; `column` is the column's key. */
export interface LocalIssue {
  sheet: Sheet;
  row: number;
  code:
    | "required"
    | "invalidDate"
    | "invalidAmount"
    | "invalidNumber"
    | "unknownAccount"
    | "ambiguousAccount"
    | "unknownCard"
    | "unknownCategory"
    | "unknownValue"
    | "duplicateRef"
    | "unknownRef";
  column: string;
  value?: string;
}

export interface ResolvedTemplate {
  request: imports.TemplateImportRequest;
  issues: LocalIssue[];
  /** Category names the file uses that don't exist yet (only with `createUnknownCategories`):
   * they are created as the person's own when the import is confirmed (specs/044). */
  pendingCategories: string[];
}

export interface ResolveOptions {
  /** An unknown category name isn't a problem: it becomes a new category of the person's own. */
  createUnknownCategories?: boolean;
}

/** A typed day as an instant: the START of that day in the USER's zone, like every
 * date field of the app (and the statement importer). Midnight UTC is the previous
 * evening in Chile, so a movement would show — and a statement start — a day early. */
const iso = (ymd: string) => new Date(`${ymd}T00:00:00`).toISOString();
/** The END of a day in the user's zone: a billing period closes after every movement
 * dated that day, whatever its time. */
const isoEnd = (ymd: string) => new Date(`${ymd}T23:59:59.999`).toISOString();
const text = (cell: Cell | undefined): string =>
  cell === null || cell === undefined ? "" : String(cell).trim();

/**
 * Turns a read template into the API request, resolving every name to its id
 * with the same data the template was generated from, and reporting what can
 * already be told wrong here — a missing required cell, an unreadable date or
 * amount, a name that isn't one of the user's, a reference that repeats or points
 * nowhere. Business rules (balances, limits, instalment counts) stay the API's.
 */
export function resolveTemplate(
  file: TemplateSheetsRead,
  refs: TemplateRefs,
  labelers: Labelers,
  mode: imports.TemplateImportMode = "MERGE",
  options: ResolveOptions = {},
): ResolvedTemplate {
  const issues: LocalIssue[] = [];
  const pendingCategories = new Map<string, string>();
  // Rows a pre-filled template marked as already in the app: skipped when adding,
  // the whole history when replacing everything.
  const read = Object.fromEntries(
    Object.entries(file).map(([k, rows]) => [
      k,
      mode === "REPLACE" ? rows : rows.filter((r) => !r.existing),
    ]),
  ) as TemplateSheetsRead;

  // ── Lookups, by normalized label in every language ──────────────────────────
  // A REPLACE deletes the app's accounts: only the file's own are valid names.
  const appAccounts = mode === "REPLACE" ? [] : refs.accounts;
  const appCards = mode === "REPLACE" ? [] : refs.cards;
  const accountsByName = new Map<string, string[]>();
  const addAccount = (name: string, id: string) => {
    const key = normalize(name);
    accountsByName.set(key, [...(accountsByName.get(key) ?? []), id]);
  };
  for (const a of appAccounts) addAccount(a.name, a.id);
  const allCards: { id: string; accountId: string; accountName: string; last4: string }[] = [
    ...appCards,
  ];
  const cardsByLabel = new Map(
    appCards.map((c) => [normalize(cardLabel(c.accountName, c.last4)), c.id]),
  );
  const categories: CategoryCandidate[] = refs.categories
    .filter((c) => reference.isCategorySelectable(c))
    .map((c) => ({
      id: c.id,
      names: c.name
        ? [c.name]
        : [
            c.code ?? "",
            ...labelers.map((t) => t(`categories.${c.code}`, { defaultValue: c.code ?? "" })),
          ],
    }));
  const fixed = new Map<ListKey, Map<string, string>>();
  for (const [list, values] of Object.entries(FIXED_LISTS) as [ListKey, readonly string[]][]) {
    const map = new Map<string, string>();
    for (const value of values) {
      map.set(normalize(value), value);
      for (const t of labelers) map.set(normalize(t(valueKey(list, value))), value);
    }
    fixed.set(list, map);
  }
  const currencies = new Set(refs.currencies);
  const fields = refs.customFields ?? [];

  /** A row's custom field values (specs/036): an empty cell is left out (its default
   * then applies), an unreadable one is an issue on its column. */
  const customValuesOf = (sheet: Sheet, r: TemplateCellRow) => {
    const values: Record<string, customFieldsContract.CustomFieldValue> = {};
    let ok = true;
    for (const field of fieldsForSheet(fields, sheet)) {
      const cell = r.cells[customColumnKey(field.id)] ?? null;
      if (cell === null || String(cell).trim() === "") continue;
      const parsed = parseCustomCell(field, cell, labelers);
      if (parsed.ok) values[field.id] = parsed.value;
      else {
        issues.push({
          sheet,
          row: r.row,
          code: "unknownValue",
          column: customColumnKey(field.id),
          value: String(cell),
        });
        ok = false;
      }
    }
    return { ok, values: Object.keys(values).length > 0 ? values : undefined };
  };

  /** Per-row reader: each getter records its own issue and returns undefined. */
  const reader = (sheet: Sheet, r: TemplateCellRow) => {
    const spec = TEMPLATE_SHEETS.find((s) => s.key === sheet)!;
    const required = (column: string) =>
      spec.columns.find((c) => c.key === column)?.required ?? false;
    let failed = false;
    const fail = (issue: Omit<LocalIssue, "sheet" | "row">) => {
      issues.push({ sheet, row: r.row, ...issue });
      failed = true;
      return undefined;
    };
    const present = (column: string): string | undefined => {
      const value = text(r.cells[column]);
      if (value) return value;
      if (required(column)) fail({ code: "required", column });
      return undefined;
    };
    return {
      get failed() {
        return failed;
      },
      str: (column: string) => present(column),
      date: (column: string, end = false) => {
        if (!present(column)) return undefined;
        const ymd = parseDate(r.cells[column] ?? null);
        if (!ymd) return fail({ code: "invalidDate", column });
        return end ? isoEnd(ymd) : iso(ymd);
      },
      money: (
        column: string,
        opts: { absolute?: boolean; percent?: boolean; signed?: boolean } = {},
      ) => {
        const raw = present(column);
        if (!raw) return undefined;
        const cell = r.cells[column] ?? null;
        const isPercent = opts.percent && typeof cell === "string" && cell.trim().endsWith("%");
        let amount = parseAmount(isPercent ? (cell as string).trim().slice(0, -1) : cell);
        if (amount === null) return fail({ code: "invalidAmount", column });
        if (opts.absolute && amount.startsWith("-")) amount = amount.slice(1);
        if (isPercent) amount = String(Number(amount) / 100);
        if (!opts.percent && !opts.signed && !(Number(amount) > 0)) {
          return fail({ code: "invalidAmount", column });
        }
        return amount;
      },
      int: (column: string, fallback?: number) => {
        const raw = present(column);
        if (!raw) return fallback;
        const n = Number(r.cells[column]);
        return Number.isInteger(n) && n > 0 ? n : fail({ code: "invalidNumber", column });
      },
      list: (column: string, of: ListKey, fallback?: string) => {
        const raw = present(column);
        if (!raw) return fallback;
        const value = fixed.get(of)!.get(normalize(raw));
        return value ?? fail({ code: "unknownValue", column, value: raw });
      },
      currency: (column: string) => {
        const raw = present(column);
        if (!raw) return undefined;
        const code = raw.toUpperCase();
        return currencies.has(code) ? code : fail({ code: "unknownValue", column, value: raw });
      },
      account: (column: string) => {
        const raw = present(column);
        if (!raw) return undefined;
        const ids = accountsByName.get(normalize(raw)) ?? [];
        if (ids.length === 0) return fail({ code: "unknownAccount", column, value: raw });
        if (ids.length > 1) return fail({ code: "ambiguousAccount", column, value: raw });
        return ids[0];
      },
      card: (column: string, accountId?: string) => {
        const raw = present(column);
        if (!raw) return undefined;
        const exact = cardsByLabel.get(normalize(raw));
        if (exact) return exact;
        // Just the digits ("4827", "•••• 4827"): the row's account's card, or the
        // only card with those digits.
        const digits = raw.replace(/\D/g, "");
        if (digits.length >= 4) {
          const last4 = digits.slice(-4);
          const matches = allCards.filter(
            (c) => c.last4 === last4 && (!accountId || c.accountId === accountId),
          );
          if (matches.length === 1) return matches[0]!.id;
        }
        return fail({ code: "unknownCard", column, value: raw });
      },
      category: (column: string) => {
        const raw = present(column);
        if (!raw) return undefined;
        const matched = matchCategory(raw, categories);
        if (matched) return matched;
        if (options.createUnknownCategories) {
          // Created as the person's own when the import is confirmed; the row carries none until then.
          if (!pendingCategories.has(normalize(raw)))
            pendingCategories.set(normalize(raw), raw.trim());
          return undefined;
        }
        return fail({ code: "unknownCategory", column, value: raw });
      },
    };
  };

  /** Unique references within a sheet; returns the set of known ones. */
  const refsOf = (sheet: Sheet, rows: TemplateCellRow[]) => {
    const known = new Set<string>();
    for (const r of rows) {
      const raw = text(r.cells.ref);
      if (!raw) continue;
      const key = normalize(raw);
      if (known.has(key)) {
        issues.push({ sheet, row: r.row, code: "duplicateRef", column: "ref", value: raw });
      }
      known.add(key);
    }
    return known;
  };
  const checkRef = (sheet: Sheet, r: TemplateCellRow, known: Set<string>, column = "ref") => {
    const raw = text(r.cells[column]);
    if (raw && !known.has(normalize(raw))) {
      issues.push({ sheet, row: r.row, code: "unknownRef", column, value: raw });
      return false;
    }
    return true;
  };

  const request: imports.TemplateImportRequest = {
    mode,
    balanceModes: [],
    accounts: [],
    cards: [],
    statements: [],
    movements: [],
    transfers: [],
    debts: [],
    debtPayments: [],
    plans: [],
    planPayments: [],
    recurring: [],
    goals: [],
    contributions: [],
  };

  // Accounts and cards the file defines come first: every other sheet names them.
  const institutionsByName = new Map(
    (refs.institutions ?? []).map((i) => [normalize(i.name), i.id]),
  );
  const definedNames = new Map<string, string>();
  for (const r of read.accounts) {
    const get = reader("accounts", r);
    const name = get.str("name");
    const institution = get.str("institution");
    const row = {
      row: r.row,
      id: tempRowId(),
      name,
      type: get.list("type", "accountType"),
      status: get.list("status", "accountStatus", "ACTIVE"),
      currency: get.currency("currency"),
      institution,
      institutionId: institution ? institutionsByName.get(normalize(institution)) : undefined,
      accountNumber: get.str("accountNumber") ?? numberText(r.cells.accountNumber),
      openingBalance: get.money("openingBalance", { signed: true }) ?? "0",
      creditLimit: get.money("creditLimit", { signed: true }),
      creditUsedInitial: get.money("creditUsedInitial", { signed: true }),
      overdraftLimit: get.money("overdraftLimit", { signed: true }),
      balanceCeiling: get.money("balanceCeiling", { signed: true }),
      minimumPaymentPercent: percentText(r.cells.minimumPaymentPercent),
    };
    if (get.failed || !name) continue;
    if (accountsByName.has(normalize(name))) {
      issues.push({
        sheet: "accounts",
        row: r.row,
        code: "duplicateRef",
        column: "name",
        value: name,
      });
      continue;
    }
    addAccount(name, row.id);
    definedNames.set(row.id, name);
    request.accounts.push(row as imports.TemplateAccount);
  }
  for (const r of read.cards) {
    const get = reader("cards", r);
    const accountId = get.account("account");
    const last4 = digitsText(r.cells.last4);
    const expiry = parseExpiry(r.cells.expiry);
    if (!last4 && text(r.cells.last4)) {
      issues.push({
        sheet: "cards",
        row: r.row,
        code: "unknownValue",
        column: "last4",
        value: text(r.cells.last4),
      });
    }
    if (!expiry && text(r.cells.expiry)) {
      issues.push({ sheet: "cards", row: r.row, code: "invalidDate", column: "expiry" });
    }
    const row = {
      row: r.row,
      id: tempRowId(),
      accountId,
      kind: get.list("kind", "cardKind"),
      last4,
      expiryMonth: expiry?.month,
      expiryYear: expiry?.year,
      name: get.str("name"),
      network: get.list("network", "cardNetwork"),
      isVirtual: get.list("isVirtual", "yesNo") === "YES" || undefined,
      isAdditional: get.list("isAdditional", "yesNo") === "YES" || undefined,
      cardholderName: get.str("cardholderName"),
      ownLimit: get.money("ownLimit"),
      extraLimitCurrency: get.currency("extraLimitCurrency"),
      extraLimit: get.money("extraLimit"),
      isActive: get.list("isActive", "yesNo") === "NO" ? false : undefined,
    };
    if (get.failed || !last4 || !expiry || !accountId) continue;
    // Only an account defined in this same file can take a new card.
    const accountName = definedNames.get(accountId);
    if (!accountName) {
      issues.push({
        sheet: "cards",
        row: r.row,
        code: "unknownAccount",
        column: "account",
        value: text(r.cells.account),
      });
      continue;
    }
    allCards.push({ id: row.id, accountId, accountName, last4 });
    cardsByLabel.set(normalize(cardLabel(accountName, last4)), row.id);
    request.cards.push(row as imports.TemplateCard);
  }

  // Recurring references first: a movement may name the series it pays.
  const recurringRefs = refsOf("recurring", read.recurring);
  for (const r of read.movements) {
    const get = reader("movements", r);
    const bankAccountId = get.account("account");
    const row = {
      row: r.row,
      occurredAt: get.date("date"),
      type: get.list("type", "movementType") as "INCOME" | "EXPENSE" | undefined,
      amount: get.money("amount", { absolute: true }),
      currency: get.currency("currency"),
      bankAccountId,
      cardId: get.card("card", bankAccountId),
      categoryId: get.category("category"),
      description: get.str("description"),
      observation: get.str("observation"),
      emisor: get.str("emisor"),
      receptor: get.str("receptor"),
      lugar: get.str("lugar"),
      financeCharge: get.list("financeCharge", "yesNo") === "YES" || undefined,
      recurringRef: get.str("recurring"),
    };
    const custom = customValuesOf("movements", r);
    if (custom.values) Object.assign(row, { customFields: custom.values });
    if (checkRef("movements", r, recurringRefs, "recurring") && !get.failed && custom.ok) {
      request.movements.push(row as imports.TemplateMovement);
    }
  }

  for (const r of read.transfers) {
    const get = reader("transfers", r);
    const amount = get.money("amount");
    const row = {
      row: r.row,
      occurredAt: get.date("date"),
      fromAccountId: get.account("fromAccount"),
      toAccountId: get.account("toAccount"),
      outgoingAmount: amount,
      incomingAmount: get.money("incomingAmount") ?? amount,
      description: get.str("description"),
    };
    const custom = customValuesOf("transfers", r);
    if (custom.values) Object.assign(row, { customFields: custom.values });
    if (!get.failed && custom.ok) request.transfers.push(row as imports.TemplateTransfer);
  }

  const debtRefs = refsOf("debts", read.debts);
  for (const r of read.debts) {
    const get = reader("debts", r);
    const row = {
      row: r.row,
      ref: get.str("ref"),
      direction: get.list("direction", "direction"),
      counterparty: get.str("counterparty"),
      title: get.str("title"),
      principal: get.money("principal"),
      currency: get.currency("currency"),
      openedAt: get.date("openedAt"),
      dueAt: get.date("dueAt"),
      totalInstallments: get.int("installments", 1),
      frequency: get.list("frequency", "planFrequency", "MONTHLY"),
      frequencyInterval: get.int("every", 1),
      paymentAccountId: get.account("account"),
      notes: get.str("notes"),
    };
    if (!get.failed) request.debts.push(row as imports.TemplateDebt);
  }
  for (const r of read.debtPayments) {
    const get = reader("debtPayments", r);
    const row = {
      row: r.row,
      debtRef: get.str("ref"),
      paidAt: get.date("date"),
      accountId: get.account("account"),
      amount: get.money("amount"),
    };
    if (checkRef("debtPayments", r, debtRefs) && !get.failed) {
      request.debtPayments.push(row as imports.TemplateDebtPayment);
    }
  }

  const planRefs = refsOf("plans", read.plans);
  for (const r of read.plans) {
    const get = reader("plans", r);
    const row = {
      row: r.row,
      ref: get.str("ref"),
      title: get.str("title"),
      startDate: get.date("startDate"),
      totalPrincipal: get.money("totalPrincipal"),
      installmentCount: get.int("installments"),
      currency: get.currency("currency"),
      frequency: get.list("frequency", "planFrequency", "MONTHLY"),
      frequencyInterval: get.int("every", 1),
      aprPerPeriod: get.money("interest", { percent: true }),
      cardId: get.card("card"),
      categoryId: get.category("category"),
      paymentAccountId: get.account("account"),
    };
    if (!get.failed) request.plans.push(row as imports.TemplatePlan);
  }
  for (const r of read.planPayments) {
    const get = reader("planPayments", r);
    const row = {
      row: r.row,
      planRef: get.str("ref"),
      sequence: get.int("sequence"),
      paidAt: get.date("date"),
      accountId: get.account("account"),
      amount: get.money("amount"),
      freesCredit: get.list("freesCredit", "yesNo") === "NO" ? false : undefined,
    };
    if (checkRef("planPayments", r, planRefs) && !get.failed) {
      request.planPayments.push(row as imports.TemplatePlanPayment);
    }
  }

  for (const r of read.recurring) {
    const get = reader("recurring", r);
    const bankAccountId = get.account("account");
    const row = {
      row: r.row,
      ref: get.str("ref"),
      label: get.str("label"),
      amount: get.money("amount"),
      currency: get.currency("currency"),
      frequency: get.list("frequency", "recurrenceFrequency"),
      interval: get.int("every", 1),
      anchorDate: get.date("anchorDate"),
      endDate: get.date("endDate"),
      bankAccountId,
      cardId: get.card("card", bankAccountId),
      categoryId: get.category("category"),
      notes: get.str("notes"),
    };
    if (!get.failed) request.recurring.push(row as imports.TemplateRecurring);
  }

  const goalRefs = refsOf("goals", read.goals);
  for (const r of read.goals) {
    const get = reader("goals", r);
    const row = {
      row: r.row,
      ref: get.str("ref"),
      title: get.str("title"),
      targetAmount: get.money("targetAmount"),
      currency: get.currency("currency"),
      deadline: get.date("deadline"),
      notes: get.str("notes"),
    };
    if (!get.failed) request.goals.push(row as imports.TemplateGoal);
  }
  for (const r of read.contributions) {
    const get = reader("contributions", r);
    const row = {
      row: r.row,
      goalRef: get.str("ref"),
      contributedAt: get.date("date"),
      amount: get.money("amount"),
      bankAccountId: get.account("account"),
    };
    if (checkRef("contributions", r, goalRefs) && !get.failed) {
      request.contributions.push(row as imports.TemplateContribution);
    }
  }

  for (const r of read.statements) {
    const get = reader("statements", r);
    const row = {
      row: r.row,
      accountId: get.account("account"),
      currency: get.currency("currency"),
      periodStart: get.date("periodStart"),
      closedAt: get.date("closedAt", true),
      dueDate: get.date("dueDate", true),
      paidAt: get.date("paidAt"),
      paidAmount: get.money("paidAmount"),
      paidFromAccountId: get.account("paidFrom"),
    };
    if (!get.failed) request.statements.push(row as imports.TemplateStatement);
  }

  // Undefined optional fields are dropped by JSON; keep the request tidy anyway.
  for (const key of imports.TEMPLATE_SHEET_KEYS) {
    request[key] = request[key].map((row) =>
      Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)),
    ) as never;
  }

  return { request, issues, pendingCategories: [...pendingCategories.values()] };
}

/** A cell that may hold a number Excel stripped of its text form (an account
 * number typed as 00123 comes back as 123 unless the column is text). */
function numberText(cell: Cell | undefined): string | undefined {
  return typeof cell === "number" ? String(cell) : undefined;
}

/** Four digits, restoring a leading zero Excel dropped (0867 → 867). */
function digitsText(cell: Cell | undefined): string | undefined {
  if (cell === null || cell === undefined) return undefined;
  const digits = String(cell).replace(/\D/g, "");
  if (digits.length === 0 || digits.length > 4) return undefined;
  return digits.padStart(4, "0");
}

/** "06/2031", "6-31", or a date cell Excel made of it. */
function parseExpiry(cell: Cell | undefined): { month: number; year: number } | undefined {
  if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
    return { month: cell.getUTCMonth() + 1, year: cell.getUTCFullYear() };
  }
  const m = /^(\d{1,2})\s*[/.-]\s*(\d{2}|\d{4})$/.exec(text(cell));
  if (!m) return undefined;
  const month = Number(m[1]);
  const year = m[2]!.length === 2 ? 2000 + Number(m[2]) : Number(m[2]);
  return month >= 1 && month <= 12 ? { month, year } : undefined;
}

/** "5%", "5" or 0.05 → "5" (the percentage, as the account stores it). */
function percentText(cell: Cell | undefined): string | undefined {
  if (cell === null || cell === undefined || text(cell) === "") return undefined;
  if (typeof cell === "number") return String(cell < 1 ? +(cell * 100).toFixed(4) : cell);
  const amount = parseAmount(text(cell).replace("%", "").trim());
  return amount ?? undefined;
}
