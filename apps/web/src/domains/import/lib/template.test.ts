import { describe, expect, it } from "vitest";

import type { reference } from "@finance/contracts";

import i18n from "../../../i18n";
import { buildTemplate, type TemplateRefs } from "./buildTemplate";
import type { Matrix, Sheet } from "./importParsing";
import {
  parseTemplateSheets,
  readTemplate,
  readTemplateFile,
  templateScope,
  TemplateReadError,
} from "./readTemplate";
import { resolveTemplate } from "./resolveTemplate";
import { existingRows, type ExistingData } from "./templateData";
import { columnHelpKey, MARKER_SHEET, TEMPLATE_SHEETS, TEMPLATE_VERSION } from "./templateSpec";

/** A typed day as the resolver sends it: the start of that day in the local zone. */
const localStart = (ymd: string) => new Date(`${ymd}T00:00:00`).toISOString();

const es = i18n.getFixedT("es");
const en = i18n.getFixedT("en");
const labelers = [es, en];

const BCI = "01890a5d-ac96-774b-bcce-b302099a8001";
const MACH = "01890a5d-ac96-774b-bcce-b302099a8002";
const TC = "01890a5d-ac96-774b-bcce-b302099a8003";
const VISA = "01890a5d-ac96-774b-bcce-b302099a8004";
const SUPER = "01890a5d-ac96-774b-bcce-b302099a8005";
const SAVINGS = "01890a5d-ac96-774b-bcce-b302099a8006";

const category = (id: string, code: string, isSystem = false): reference.Category =>
  ({ id, code, kind: "EXPENSE", isSystem, sortOrder: 0 }) as reference.Category;

const refs: TemplateRefs = {
  accounts: [
    { id: BCI, name: "BCI", type: "CHECKING", currency: "CLP" },
    { id: MACH, name: "MACH", type: "SIGHT", currency: "CLP" },
    { id: TC, name: "BCI Visa", type: "CREDIT_CARD", currency: "CLP" },
  ],
  cards: [{ id: VISA, accountId: TC, accountName: "BCI Visa", last4: "4827" }],
  categories: [category(SUPER, "SUPERMARKET"), category(SAVINGS, "SAVINGS", true)],
  currencies: ["CLP", "USD", "CLF"],
};

/** jsdom's Blob/File lack `arrayBuffer()`, which every browser has — read it the
 * old way and hand the reader a File that has it. */
function bytesOf(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}
function xlsxFile(bytes: ArrayBuffer): File {
  const file = new File([bytes], "plantilla.xlsx");
  Object.defineProperty(file, "arrayBuffer", { value: async () => bytes });
  return file;
}

/** A workbook as `readSpreadsheet` returns it, built by hand. */
function workbook(sheets: Record<string, Matrix>, version: number = TEMPLATE_VERSION): Sheet[] {
  return [
    ...Object.entries(sheets).map(([name, matrix]) => ({ name, matrix })),
    {
      name: MARKER_SHEET,
      matrix: [
        ["version", version],
        ["locale", "es"],
      ],
    },
  ];
}

describe("template column descriptions", () => {
  it("describes every column of every sheet, in both languages", () => {
    for (const t of labelers) {
      for (const sheet of TEMPLATE_SHEETS) {
        for (const column of sheet.columns) {
          const key = columnHelpKey(sheet.key, column.key);
          expect(i18n.exists(key, { lng: t === es ? "es" : "en" }), key).toBe(true);
        }
      }
    }
  });
});

describe("buildTemplate → readTemplate (real .xlsx round trip)", () => {
  it("writes every sheet, a hidden marker the reader recognises, and empty data sheets", async () => {
    const bytes = await bytesOf(await buildTemplate({ refs, t: es, locale: "es" }));
    // An untouched template is recognised — and has nothing to import.
    await expect(readTemplate(xlsxFile(bytes), labelers)).rejects.toMatchObject({
      reason: "empty",
    });

    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Instrucciones",
      "Cuentas",
      "Tarjetas",
      "Movimientos",
      "Traspasos",
      "Deudas",
      "Pagos de deudas",
      "Cuotas",
      "Pagos de cuotas",
      "Gastos fijos",
      "Metas",
      "Aportes",
      "Facturaciones",
      "Referencia",
      MARKER_SHEET,
    ]);
    expect(wb.getWorksheet(MARKER_SHEET)!.state).toBe("veryHidden");
    // Each header carries its description, also listed on Instructions.
    const financeHelp = es(columnHelpKey("movements", "financeCharge"));
    const financeColumn =
      TEMPLATE_SHEETS.find((sh) => sh.key === "movements")!.columns.findIndex(
        (c) => c.key === "financeCharge",
      ) + 1;
    expect(wb.getWorksheet("Movimientos")!.getCell(1, financeColumn).note).toBe(financeHelp);
    const helpLines = wb.getWorksheet("Instrucciones")!.getColumn(1).values.map(String);
    expect(helpLines.some((line) => line.endsWith(financeHelp))).toBe(true);
    // Only the user's active accounts and non-system categories are offered.
    const ref = wb.getWorksheet("Referencia")!;
    // The app's own first, then formulas following the file's Accounts/Cards sheets.
    const plain = (col: number) =>
      ref
        .getColumn(col)
        .values.slice(2)
        .filter((v) => typeof v === "string");
    expect(plain(1)).toEqual(["BCI", "MACH", "BCI Visa"]);
    expect(plain(2)).toEqual(["BCI Visa · ····4827"]);
    expect(ref.getCell(5, 1).formula).toContain("Cuentas");
    expect(ref.getColumn(3).values.slice(2)).toEqual([
      es("categories.SUPERMARKET"),
      es("categories.SAVINGS"),
    ]);

    // Filled in by the user, then read back.
    const movements = wb.getWorksheet("Movimientos")!;
    movements.getRow(2).values = [
      new Date(Date.UTC(2025, 10, 28)),
      "Gasto",
      15000,
      null, // Moneda: empty = the account's own
      "BCI",
      null,
      es("categories.SUPERMARKET"),
      "Jumbo",
    ];
    // A charge in the card's other currency.
    movements.getRow(3).values = [
      new Date(Date.UTC(2026, 6, 9)),
      "Gasto",
      13.07,
      "USD",
      "BCI Visa",
    ];
    const filled = await wb.xlsx.writeBuffer();
    const read = await readTemplate(xlsxFile(filled as ArrayBuffer), labelers);
    expect(read.movements).toHaveLength(2);
    const { request, issues } = resolveTemplate(read, refs, labelers);
    expect(issues).toEqual([]);
    expect(request.movements[0]).toMatchObject({
      row: 2,
      occurredAt: localStart("2025-11-28"),
      type: "EXPENSE",
      amount: "15000",
      bankAccountId: BCI,
      categoryId: SUPER,
      description: "Jumbo",
    });
    expect(request.movements[0]!.currency).toBeUndefined();
    expect(request.movements[1]).toMatchObject({
      currency: "USD",
      amount: "13.07",
      bankAccountId: TC,
    });
  }, 30_000);
});

describe("pre-filled template", () => {
  const tx = (over: Record<string, unknown>) => ({
    id: "tx",
    type: "EXPENSE",
    amount: "15000",
    currency: "CLP",
    occurredAt: "2025-11-28T15:00:00.000Z",
    bankAccountId: BCI,
    cardId: null,
    categoryId: SUPER,
    description: "Jumbo",
    observation: null,
    emisor: null,
    receptor: null,
    lugar: null,
    financeCharge: false,
    transferGroupId: null,
    installmentPlanId: null,
    debtId: null,
    recurringExpenseId: null,
    savingsEntryId: null,
    savingsGoalId: null,
    paidStatementId: null,
    paidStatementAccountId: null,
    prepaymentStatementId: null,
    prepaymentAccountId: null,
    settlesStatementId: null,
    transferStatementId: null,
    ...over,
  });
  const data = {
    accounts: refs.accounts.map((a) => ({ ...a, cards: [] })),
    transactions: [
      tx({ id: "t-1" }),
      // A transfer pair: one row on Traspasos, not two movements.
      tx({ id: "t-2", transferGroupId: "g-1", categoryId: null, description: null }),
      tx({ id: "t-3", type: "INCOME", bankAccountId: MACH, transferGroupId: "g-1" }),
    ],
    debts: [],
    plans: [],
    recurring: [],
    goals: [],
    entries: [],
    categories: refs.categories,
    statements: [],
  } as unknown as ExistingData;

  it("writes the user's data tagged with its id, and imports only rows added below", async () => {
    const existing = existingRows(data, es);
    expect(existing.movements.map((r) => r.id)).toEqual(["t-1"]);
    expect(existing.transfers).toEqual([
      {
        id: "g-1",
        cells: expect.objectContaining({ fromAccount: "BCI", toAccount: "MACH", amount: 15000 }),
      },
    ]);

    expect(existing.accounts.map((r) => r.cells.name)).toEqual(["BCI", "MACH", "BCI Visa"]);

    const bytes = await bytesOf(await buildTemplate({ refs, t: es, locale: "es", existing }));
    // Only existing rows: adding finds nothing new.
    const untouched = await readTemplate(xlsxFile(bytes), labelers);
    expect(resolveTemplate(untouched, refs, labelers).request.movements).toEqual([]);

    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes);
    const movements = wb.getWorksheet("Movimientos")!;
    const idColumn = TEMPLATE_SHEETS.find((sh) => sh.key === "movements")!.columns.length + 1;
    expect(movements.getCell(1, idColumn).value).toBe("ID mifik");
    expect(movements.getCell(2, idColumn).value).toBe("t-1");
    expect(movements.getCell(2, 5).value).toBe("BCI");
    movements.getRow(3).values = [new Date(Date.UTC(2025, 11, 1)), "Gasto", 2000, null, "MACH"];
    const filled = await wb.xlsx.writeBuffer();
    const read = await readTemplate(xlsxFile(filled as ArrayBuffer), labelers);
    // Adding: only the new row.
    const merged = resolveTemplate(read, refs, labelers);
    expect(merged.issues).toEqual([]);
    expect(merged.request.movements.map((m) => m.row)).toEqual([3]);
    expect(merged.request.transfers).toEqual([]);
    expect(merged.request.accounts).toEqual([]);
    // Replacing: the whole history, on accounts the file itself defines.
    const replaced = resolveTemplate(read, refs, labelers, "REPLACE");
    expect(replaced.issues).toEqual([]);
    expect(replaced.request.mode).toBe("REPLACE");
    expect(replaced.request.accounts.map((a) => a.name)).toEqual(["BCI", "MACH", "BCI Visa"]);
    expect(replaced.request.movements.map((m) => m.row)).toEqual([2, 3]);
    expect(replaced.request.transfers).toHaveLength(1);
    const bci = replaced.request.accounts.find((a) => a.name === "BCI")!;
    expect(replaced.request.movements[0]!.bankAccountId).toBe(bci.id);
    expect(bci.id).not.toBe(BCI);
  }, 30_000);
});

describe("pre-filled template — a period transferred to pesos", () => {
  it("goes out as a USD period paid by bookkeeping plus its pesos charge on Movimientos", () => {
    const base = {
      id: "x",
      type: "EXPENSE",
      currency: "CLP",
      bankAccountId: TC,
      cardId: null,
      categoryId: null,
      description: "BCI Visa",
      observation: null,
      emisor: null,
      receptor: null,
      lugar: null,
      financeCharge: false,
      transferGroupId: null,
      installmentPlanId: null,
      debtId: null,
      recurringExpenseId: null,
      savingsEntryId: null,
      savingsGoalId: null,
      paidStatementId: null,
      paidStatementAccountId: null,
      prepaymentStatementId: null,
      prepaymentAccountId: null,
      settlesStatementId: null,
      transferStatementId: null,
    };
    const data = {
      accounts: refs.accounts.map((a) => ({ ...a, cards: [] })),
      transactions: [
        // The pesos charge the transfer wrote on the card account.
        {
          ...base,
          id: "charge",
          amount: "19840",
          occurredAt: localStart("2026-11-05"),
          financeCharge: true,
          transferStatementId: "st-usd",
        },
        // Its USD settlement: bookkeeping, never a row of its own.
        {
          ...base,
          id: "settle",
          type: "INCOME",
          amount: "20",
          currency: "USD",
          occurredAt: localStart("2026-11-05"),
          settlesStatementId: "st-usd",
        },
      ],
      debts: [],
      plans: [],
      recurring: [],
      goals: [],
      entries: [],
      categories: refs.categories,
      statements: [
        {
          id: "st-usd",
          accountId: TC,
          currency: "USD",
          periodStart: localStart("2026-09-18"),
          closedAt: localStart("2026-10-21"),
          dueDate: localStart("2026-11-05"),
          paidAt: null,
          paidAmount: "0",
          amount: "20",
          transferredAt: localStart("2026-11-05"),
        },
      ],
    } as unknown as ExistingData;

    const rows = existingRows(data, es);
    expect(rows.movements.map((r) => [r.id, r.cells.amount, r.cells.financeCharge])).toEqual([
      ["charge", 19840, es("import.template.values.yesNo.YES")],
    ]);
    expect(rows.statements[0]!.cells).toMatchObject({
      currency: "USD",
      paidAmount: 20,
      paidFrom: null,
    });
    expect(rows.statements[0]!.cells.paidAt).not.toBeNull();
  });
});

describe("parseTemplateSheets", () => {
  it("refuses a workbook without the marker, and one of another version", () => {
    expect(() => parseTemplateSheets([{ name: "Hoja1", matrix: [["a"]] }], labelers)).toThrow(
      TemplateReadError,
    );
    try {
      parseTemplateSheets(workbook({ Movimientos: [["Fecha"], ["x"]] }, 99), labelers);
    } catch (e) {
      expect((e as TemplateReadError).reason).toBe("outdated");
    }
  });

  it("recognises sheets and headers in either language, skipping blank rows", () => {
    const read = parseTemplateSheets(
      workbook({
        Movements: [
          ["Date", "Type", "Amount", "Account", "Unknown column"],
          [null, null, null, null, null],
          ["01/02/2026", "Expense", "1.500", "bci", "ignored"],
        ],
      }),
      labelers,
    );
    expect(read.movements).toEqual([
      { row: 3, cells: { date: "01/02/2026", type: "Expense", amount: "1.500", account: "bci" } },
    ]);
  });
});

describe("resolveTemplate", () => {
  const read = (sheets: Record<string, Matrix>) => parseTemplateSheets(workbook(sheets), labelers);

  it("reads text dates day-first and Chilean amounts", () => {
    const { request, issues } = resolveTemplate(
      read({
        Movimientos: [
          ["Fecha", "Tipo", "Monto", "Cuenta"],
          ["28/11/2025", "Ingreso", "1.234.567", "BCI"],
        ],
      }),
      refs,
      labelers,
    );
    expect(issues).toEqual([]);
    expect(request.movements[0]).toMatchObject({
      occurredAt: localStart("2025-11-28"),
      type: "INCOME",
      amount: "1234567",
    });
  });

  it("reports missing and unreadable cells and unknown names, on their sheet and row", () => {
    const { request, issues } = resolveTemplate(
      read({
        Movimientos: [
          ["Fecha", "Tipo", "Monto", "Cuenta", "Tarjeta", "Categoría"],
          ["mañana", "Gasto", "", "Santander", "9999", "Casino"],
        ],
      }),
      refs,
      labelers,
    );
    expect(request.movements).toEqual([]);
    expect(issues.map((i) => `${i.sheet}:${i.row}:${i.column}:${i.code}`)).toEqual([
      "movements:2:account:unknownAccount",
      "movements:2:date:invalidDate",
      "movements:2:amount:required",
      "movements:2:card:unknownCard",
      "movements:2:category:unknownCategory",
    ]);
  });

  it("with createUnknownCategories, an unknown category is no problem: it is listed to be created (specs/044)", () => {
    const { request, issues, pendingCategories } = resolveTemplate(
      read({
        Movimientos: [
          ["Fecha", "Tipo", "Monto", "Cuenta", "Categoría"],
          ["28/11/2025", "Gasto", "1.000", "BCI", "Gimnasio Casa"],
          ["29/11/2025", "Gasto", "2.000", "BCI", "gimnasio casa"],
          ["30/11/2025", "Gasto", "3.000", "BCI", "Supermercado"],
        ],
      }),
      refs,
      labelers,
      "MERGE",
      { createUnknownCategories: true },
    );
    expect(issues).toEqual([]);
    expect(pendingCategories).toEqual(["Gimnasio Casa"]);
    expect(request.movements.map((m) => m.categoryId)).toEqual([undefined, undefined, SUPER]);
  });

  it("flags an account name two accounts share", () => {
    const { issues } = resolveTemplate(
      read({
        Movimientos: [
          ["Fecha", "Tipo", "Monto", "Cuenta"],
          ["01/01/2026", "Gasto", 1, "bci"],
        ],
      }),
      {
        ...refs,
        accounts: [...refs.accounts, { id: MACH, name: "BCI ", type: "SIGHT", currency: "CLP" }],
      },
      labelers,
    );
    expect(issues.map((i) => i.code)).toEqual(["ambiguousAccount"]);
  });

  it("matches a card by its last four digits within the row's account", () => {
    const { request } = resolveTemplate(
      read({
        Movimientos: [
          ["Fecha", "Tipo", "Monto", "Cuenta", "Tarjeta"],
          ["01/01/2026", "Gasto", 1, "BCI Visa", "•••• 4827"],
        ],
      }),
      refs,
      labelers,
    );
    expect(request.movements[0]!.cardId).toBe(VISA);
  });

  it("links payments by reference, and reports duplicate and unknown ones", () => {
    const { request, issues } = resolveTemplate(
      read({
        Deudas: [
          ["Referencia", "Dirección", "Contraparte", "Monto total", "Moneda", "Fecha", "Cuotas"],
          ["VICTOR", "Me deben", "Victor", 200000, "clp", "14/02/2026", 4],
          ["victor", "Debo", "Otro", 1, "CLP", "14/02/2026", 1],
        ],
        "Pagos de deudas": [
          ["Referencia", "Fecha", "Cuenta"],
          ["Victor", "14/03/2026", "BCI"],
          ["NADIE", "14/03/2026", "BCI"],
        ],
      }),
      refs,
      labelers,
    );
    expect(issues.map((i) => `${i.sheet}:${i.row}:${i.code}`)).toEqual([
      "debts:3:duplicateRef",
      "debtPayments:3:unknownRef",
    ]);
    expect(request.debts[0]).toMatchObject({
      ref: "VICTOR",
      direction: "OWED_TO_YOU",
      currency: "CLP",
      totalInstallments: 4,
      frequency: "MONTHLY",
      frequencyInterval: 1,
    });
    expect(request.debtPayments).toEqual([
      { row: 2, debtRef: "Victor", paidAt: localStart("2026-03-14"), accountId: BCI },
    ]);
  });

  it("a transfer's received amount defaults to the sent one; interest accepts a percent", () => {
    const { request, issues } = resolveTemplate(
      read({
        Traspasos: [
          ["Fecha", "Cuenta origen", "Cuenta destino", "Monto"],
          ["01/01/2026", "BCI", "MACH", 50000],
        ],
        Cuotas: [
          [
            "Referencia",
            "Descripción",
            "Fecha de compra",
            "Monto total",
            "Cuotas",
            "Moneda",
            "Interés por período",
          ],
          ["P", "Tele", "01/01/2026", 300000, 3, "CLP", "1,5%"],
        ],
      }),
      refs,
      labelers,
    );
    expect(issues).toEqual([]);
    expect(request.transfers[0]).toMatchObject({
      outgoingAmount: "50000",
      incomingAmount: "50000",
    });
    expect(request.plans[0]!.aprPerPeriod).toBe("0.015");
  });

  it("a fixed expense with its last payment, and movements that name it", () => {
    const { request, issues } = resolveTemplate(
      read({
        "Gastos fijos": [
          ["Referencia", "Nombre", "Monto", "Moneda", "Frecuencia", "Primera fecha", "Último pago"],
          ["SPOTIFY", "Spotify", 6990, "CLP", "Mensual", "01/01/2026", "01/04/2026"],
        ],
        Movimientos: [
          ["Fecha", "Tipo", "Monto", "Cuenta", "Gasto fijo"],
          ["01/01/2026", "Gasto", 6990, "BCI", "spotify"],
        ],
      }),
      refs,
      labelers,
    );
    expect(issues).toEqual([]);
    expect(request.recurring[0]).toMatchObject({ ref: "SPOTIFY" });
    expect(request.movements).toEqual([expect.objectContaining({ recurringRef: "spotify" })]);
  });

  // A template downloaded before "Recurrentes" became "Gastos fijos" (2026-10-11) still reads.
  it("still reads the old sheet and column names (Recurrentes / Recurrente)", () => {
    const { request, issues } = resolveTemplate(
      read({
        Recurrentes: [
          ["Referencia", "Nombre", "Monto", "Moneda", "Frecuencia", "Primera fecha", "Último pago"],
          ["SPOTIFY", "Spotify", 6990, "CLP", "Mensual", "01/01/2026", "01/04/2026"],
        ],
        Movimientos: [
          ["Fecha", "Tipo", "Monto", "Cuenta", "Recurrente"],
          ["01/01/2026", "Gasto", 6990, "BCI", "spotify"],
          ["01/02/2026", "Gasto", 6990, "BCI", "NETFLIX"],
        ],
      }),
      refs,
      labelers,
    );
    expect(request.recurring[0]).toMatchObject({
      ref: "SPOTIFY",
      endDate: localStart("2026-04-01"),
    });
    expect(request.movements).toEqual([expect.objectContaining({ recurringRef: "spotify" })]);
    expect(issues.map((i) => `${i.sheet}:${i.row}:${i.column}:${i.code}`)).toEqual([
      "movements:3:recurring:unknownRef",
    ]);
  });
});

describe("custom field columns (specs/036)", () => {
  const FIELD = "01890a5d-ac96-774b-bcce-b302099a80f1";
  const transferido = {
    id: FIELD,
    name: "Transferido",
    type: "BOOLEAN" as const,
    options: [],
    scope: { movementKinds: ["EXPENSE" as const], accountIds: [], cardKinds: [] },
    scopeBroken: false,
    defaultValue: false,
    showAsColumn: true,
    sortOrder: 0,
    valueCount: 0,
  };
  const withField: TemplateRefs = { ...refs, customFields: [transferido] };

  it("adds a column per field and reads its values back; an unreadable one is an issue", async () => {
    const bytes = await bytesOf(await buildTemplate({ refs: withField, t: es, locale: "es" }));
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes);
    const movements = wb.getWorksheet("Movimientos")!;
    const header = movements.getRow(1).values as unknown[];
    const column = header.indexOf("Transferido");
    expect(column).toBeGreaterThan(0);
    // Expense-only fields don't go on Traspasos.
    expect(
      (wb.getWorksheet("Traspasos")!.getRow(1).values as unknown[]).includes("Transferido"),
    ).toBe(false);

    const row = (r: number, value: string | null) => {
      const cells: unknown[] = [new Date(Date.UTC(2026, 0, r)), "Gasto", 1000, null, "BCI"];
      cells[column - 1] = value;
      movements.getRow(r).values = cells as never;
    };
    row(2, "Sí");
    row(3, "No");
    row(4, null);
    row(5, "tal vez");
    const filled = await wb.xlsx.writeBuffer();
    const read = await readTemplate(xlsxFile(filled as ArrayBuffer), labelers, [transferido]);
    const { request, issues } = resolveTemplate(read, withField, labelers);
    expect(issues).toEqual([
      { sheet: "movements", row: 5, code: "unknownValue", column: `cf:${FIELD}`, value: "tal vez" },
    ]);
    expect(request.movements.map((m) => m.customFields)).toEqual([
      { [FIELD]: true },
      { [FIELD]: false },
      undefined,
    ]);
    // Writes and reads a real .xlsx, like the round trips above: past 5 s on a slow CI runner.
  }, 30_000);

  it("the pre-filled template writes each movement's value", () => {
    const data = {
      accounts: [
        { id: BCI, name: "BCI", type: "CHECKING", currency: "CLP", status: "ACTIVE", cards: [] },
      ],
      transactions: [
        {
          id: "t1",
          type: "EXPENSE",
          amount: "1000",
          currency: "CLP",
          occurredAt: "2026-01-02T00:00:00.000Z",
          bankAccountId: BCI,
          cardId: null,
          categoryId: null,
          transferGroupId: null,
          financeCharge: false,
          installmentPlanId: null,
          debtId: null,
          recurringExpenseId: null,
          savingsEntryId: null,
          savingsGoalId: null,
          paidStatementId: null,
          paidStatementAccountId: null,
          prepaymentStatementId: null,
          prepaymentAccountId: null,
          settlesStatementId: null,
          transferStatementId: null,
          customFields: { [FIELD]: true },
        },
      ],
      debts: [],
      plans: [],
      recurring: [],
      goals: [],
      entries: [],
      categories: [],
      statements: [],
    } as unknown as ExistingData;
    const rows = existingRows(data, es, [transferido]);
    expect(rows.movements[0]?.cells[`cf:${FIELD}`]).toBe(es("import.template.values.yesNo.YES"));
  });
});

describe("a template of one account", () => {
  it("records the account in the hidden marker, and a whole template records none", async () => {
    const scoped = await bytesOf(
      await buildTemplate({
        refs,
        t: es,
        locale: "es",
        scopeAccountId: "acc-1",
        existing: undefined,
      }),
    );
    const whole = await bytesOf(await buildTemplate({ refs, t: es, locale: "es" }));
    const { default: ExcelJS } = await import("exceljs");
    const scopeOf = async (bytes: ArrayBuffer) => {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(bytes);
      const marker = wb.getWorksheet("_fik")!;
      return marker.getCell(3, 1).value === "account" ? marker.getCell(3, 2).value : null;
    };
    expect(await scopeOf(scoped)).toBe("acc-1");
    expect(await scopeOf(whole)).toBeNull();
  });

  it("templateScope reads the account from the marker, or null without one", () => {
    expect(
      templateScope([
        {
          name: "_fik",
          matrix: [
            ["version", 2],
            ["account", "acc-1"],
          ],
        },
      ]),
    ).toBe("acc-1");
    expect(templateScope([{ name: "_fik", matrix: [["version", 2]] }])).toBeNull();
  });

  it("the reader returns the account it is limited to", async () => {
    const bytes = await bytesOf(
      await buildTemplate({ refs, t: es, locale: "es", scopeAccountId: "acc-1" }),
    );
    // Nothing to import, but the scope is read before that.
    await expect(readTemplateFile(xlsxFile(bytes), labelers)).rejects.toMatchObject({
      reason: "empty",
    });
  });

  it("writes a debt's loan as an ordinary movement and only its payments as payments", () => {
    const base = {
      currency: "CLP",
      bankAccountId: BCI,
      cardId: null,
      categoryId: null,
      financeCharge: false,
      transferGroupId: null,
      installmentPlanId: null,
      debtId: "d1",
      recurringExpenseId: null,
      savingsEntryId: null,
      savingsGoalId: null,
      paidStatementId: null,
      paidStatementAccountId: null,
      prepaymentStatementId: null,
      prepaymentAccountId: null,
      settlesStatementId: null,
      transferStatementId: null,
    };
    const data = {
      accounts: refs.accounts.map((a) => ({ ...a, cards: [] })),
      transactions: [
        {
          ...base,
          id: "loan",
          type: "EXPENSE",
          amount: "1000",
          occurredAt: "2026-01-02T03:00:00.000Z",
        },
        {
          ...base,
          id: "paid",
          type: "INCOME",
          amount: "400",
          occurredAt: "2026-02-02T03:00:00.000Z",
        },
      ],
      debts: [
        {
          id: "d1",
          direction: "OWED_TO_YOU",
          counterparty: "Ana",
          principal: "1000",
          currency: "CLP",
          openedAt: "2026-01-02T03:00:00.000Z",
          dueAt: null,
          frequency: "MONTHLY",
        },
      ],
      plans: [],
      recurring: [],
      goals: [],
      entries: [],
      categories: [],
      statements: [],
    } as unknown as ExistingData;
    const rows = existingRows(data, es);
    expect(rows.movements.map((r) => r.id)).toEqual(["loan"]);
    expect(rows.debtPayments.map((r) => r.id)).toEqual(["paid"]);
  });
});
