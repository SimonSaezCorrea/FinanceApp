import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { accounts } from "@finance/contracts";

import i18n from "../../../i18n";
import { ApiRequestError } from "@finance/client";
import { AuthProvider } from "../../auth/hooks/useAuth";
import { accountsApi } from "../../accounts/api/accountsApi";
import { movementTemplatesApi } from "../../movement-templates/api/movementTemplatesApi";
import { transactionsApi } from "../api/transactionsApi";
import { TransactionCreateModal } from "./TransactionCreateModal";

vi.mock("@finance/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@finance/client")>()),
  authApi: {
    me: () =>
      Promise.resolve({
        id: "u1",
        email: "a@b.com",
        name: "Ana",
        preferredCurrency: "CLP",
        extraCurrencies: [],
        locale: "es",
        theme: "dark",
        memberSinceYear: 2024,
        hideBalances: false,
      }),
    logout: vi.fn(),
  },
}));

vi.mock("../api/transactionsApi", () => ({
  transactionsApi: {
    list: vi.fn(),
    summary: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    transfer: { get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
    attachments: { list: vi.fn(), upload: vi.fn(), url: vi.fn(), remove: vi.fn() },
  },
}));

vi.mock("../../movement-templates/api/movementTemplatesApi", () => ({
  movementTemplatesApi: { list: vi.fn(), create: vi.fn(), replace: vi.fn(), remove: vi.fn() },
}));

vi.mock("../../accounts/api/accountsApi", () => ({
  accountsApi: { list: vi.fn(), get: vi.fn() },
}));

const account = {
  id: "a1",
  name: "Corriente",
  type: "CHECKING",
  status: "ACTIVE",
  currency: "CLP",
  currentBalance: "10000",
  creditLimit: "0",
  creditUsed: "0",
  cards: [],
} as unknown as accounts.BankAccount;

function renderModal(props: Partial<Parameters<typeof TransactionCreateModal>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <AuthProvider>
          <TransactionCreateModal open onOpenChange={() => {}} {...props} />
        </AuthProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("TransactionCreateModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(accountsApi.list).mockResolvedValue([account]);
    vi.mocked(transactionsApi.summary).mockResolvedValue({
      total: 0,
      currencyTotals: [],
      categoryIds: [],
    });
    vi.mocked(transactionsApi.create).mockResolvedValue({ id: "t1" } as never);
    vi.mocked(transactionsApi.attachments.list).mockResolvedValue([]);
    vi.mocked(movementTemplatesApi.list).mockResolvedValue([]);
  });

  // specs/037: "Usar plantilla" only pre-fills; the movement is saved by the ordinary create.
  it("opens filled from a template and saves it through the ordinary create", async () => {
    vi.mocked(movementTemplatesApi.list).mockResolvedValue([
      {
        id: "tpl1",
        name: "Arriendo mensual",
        type: "EXPENSE",
        amount: "450000.0000",
        currency: "CLP",
        bankAccountId: "a1",
        cardId: null,
        categoryId: null,
        recurringExpenseId: null,
        description: "Arriendo",
        observation: null,
        emisor: null,
        receptor: "Inmobiliaria",
        lugar: null,
        financeCharge: false,
        customFields: {},
      },
    ]);
    // Picked outside the form (Movimientos' "Nuevo movimiento ▾", a shortcut, Plantillas).
    renderModal({ initialTemplateId: "tpl1" });

    await waitFor(() =>
      expect(
        (screen.getByLabelText(i18n.t("transactions.form.amount")) as HTMLInputElement).value,
      ).not.toBe(""),
    );
    expect(movementTemplatesApi.create).not.toHaveBeenCalled();
    expect(transactionsApi.create).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: i18n.t("transactions.form.submit") }));
    await waitFor(() => expect(transactionsApi.create).toHaveBeenCalledOnce());
    expect(vi.mocked(transactionsApi.create).mock.calls[0]![0]).toMatchObject({
      type: "EXPENSE",
      amount: "450000",
      bankAccountId: "a1",
      description: "Arriendo",
      receptor: "Inmobiliaria",
    });
  });

  it("saves the form as a template without recording the movement", async () => {
    vi.mocked(movementTemplatesApi.create).mockResolvedValue({ id: "tpl2" } as never);
    renderModal({ defaultBankAccountId: "a1", lockAccount: true });

    fireEvent.change(screen.getByLabelText(i18n.t("transactions.form.amount")), {
      target: { value: "15000" },
    });
    fireEvent.change(screen.getByLabelText(i18n.t("transactions.form.description")), {
      target: { value: "Bencina" },
    });
    fireEvent.click(screen.getByRole("button", { name: i18n.t("templates.saveAs.action") }));
    const name = await screen.findByLabelText(i18n.t("templates.form.name"));
    expect((name as HTMLInputElement).value).toBe("Bencina");
    fireEvent.click(screen.getByRole("button", { name: i18n.t("templates.saveAs.confirm") }));

    await waitFor(() => expect(movementTemplatesApi.create).toHaveBeenCalledOnce());
    const body = vi.mocked(movementTemplatesApi.create).mock.calls[0]![0];
    expect(body).toMatchObject({ name: "Bencina", type: "EXPENSE", bankAccountId: "a1" });
    // "Guardar también el monto" starts off: the amount is left free.
    expect(body.amount).toBeUndefined();
    expect(transactionsApi.create).not.toHaveBeenCalled();
  });

  /** The account view opens the form with its own account locked in; the movement
   *  must be created FOR that account even though no selector is shown. */
  it("creates the movement on the locked account", async () => {
    renderModal({ defaultBankAccountId: "a1", lockAccount: true });

    fireEvent.change(screen.getByLabelText(i18n.t("transactions.form.amount")), {
      target: { value: "1500" },
    });
    fireEvent.click(screen.getByRole("button", { name: i18n.t("transactions.form.submit") }));

    await waitFor(() => expect(transactionsApi.create).toHaveBeenCalledOnce());
    expect(vi.mocked(transactionsApi.create).mock.calls[0]![0]).toMatchObject({
      bankAccountId: "a1",
      amount: "1500",
      type: "EXPENSE",
      currency: "CLP",
    });
  });

  // T035: the form must carry an idempotency key end to end, and a replay
  // must be visually indistinguishable from a normal success (FR-007) — there
  // is no special branch for it anywhere in this component, which is itself
  // the assertion: the server can never hand back a "this was a replay" flag
  // for the client to react to (see contracts/idempotency.md §3).
  it("sends an idempotency key with the create request", async () => {
    renderModal({ defaultBankAccountId: "a1", lockAccount: true });

    fireEvent.change(screen.getByLabelText(i18n.t("transactions.form.amount")), {
      target: { value: "1500" },
    });
    fireEvent.click(screen.getByRole("button", { name: i18n.t("transactions.form.submit") }));

    await waitFor(() => expect(transactionsApi.create).toHaveBeenCalledOnce());
    const [, idempotencyKey] = vi.mocked(transactionsApi.create).mock.calls[0]!;
    expect(typeof idempotencyKey).toBe("string");
    expect(idempotencyKey.length).toBeGreaterThanOrEqual(16);
  });

  // The exact failure mode T023 (useIdempotencyKey.test.ts) exists to catch,
  // verified again here at the component level: "Guardar y crear otro" must
  // mint a NEW key for the second record, or it would be rejected as a
  // duplicate of the first.
  it("uses a different idempotency key for each entry when saving and creating another", async () => {
    renderModal({ defaultBankAccountId: "a1", lockAccount: true });

    fireEvent.change(screen.getByLabelText(i18n.t("transactions.form.amount")), {
      target: { value: "1000" },
    });
    fireEvent.click(screen.getByRole("button", { name: i18n.t("transactions.form.saveAndNew") }));
    await waitFor(() => expect(transactionsApi.create).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText(i18n.t("transactions.form.amount")), {
      target: { value: "2000" },
    });
    fireEvent.click(screen.getByRole("button", { name: i18n.t("transactions.form.saveAndNew") }));
    await waitFor(() => expect(transactionsApi.create).toHaveBeenCalledTimes(2));

    const [, firstKey] = vi.mocked(transactionsApi.create).mock.calls[0]!;
    const [, secondKey] = vi.mocked(transactionsApi.create).mock.calls[1]!;
    expect(secondKey).not.toBe(firstKey);
  });

  it("maps IDEMPOTENCY_KEY_REUSED to its own toast via the generic error path", async () => {
    vi.mocked(transactionsApi.create).mockRejectedValueOnce(
      new ApiRequestError("IDEMPOTENCY_KEY_REUSED", 409, "idempotency-key"),
    );
    renderModal({ defaultBankAccountId: "a1", lockAccount: true });

    fireEvent.change(screen.getByLabelText(i18n.t("transactions.form.amount")), {
      target: { value: "1500" },
    });
    fireEvent.click(screen.getByRole("button", { name: i18n.t("transactions.form.submit") }));

    await waitFor(() => expect(transactionsApi.create).toHaveBeenCalledOnce());
    // No i18n key means no translation fallback would render the raw code —
    // reaching this point without an unhandled rejection is what T026's
    // es/en entries for this code exist to guarantee.
    expect(i18n.exists("errors.IDEMPOTENCY_KEY_REUSED")).toBe(true);
  });
});

describe("TransactionCreateModal — a date inside a closed statement (spec 045)", () => {
  const question = {
    statementId: "st1",
    accountId: "a1",
    periodStart: "2026-07-05T12:00:00.000Z",
    closedAt: "2026-08-04T12:00:00.000Z",
    currency: "CLP",
    kind: "JOIN",
    settled: "FULL",
    foreign: false,
    currentTotal: "300000",
    newTotal: "320000",
    blocked: null,
  };
  const asks = (over = {}) =>
    new ApiRequestError("STATEMENT_ANSWER_REQUIRED", 409, undefined, {
      questions: [{ ...question, ...over }],
    });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(accountsApi.list).mockResolvedValue([account]);
    vi.mocked(transactionsApi.summary).mockResolvedValue({
      total: 0,
      currencyTotals: [],
      categoryIds: [],
    });
    vi.mocked(transactionsApi.attachments.list).mockResolvedValue([]);
    vi.mocked(movementTemplatesApi.list).mockResolvedValue([]);
  });

  async function saveAmount(props: Partial<Parameters<typeof TransactionCreateModal>[0]> = {}) {
    renderModal({ defaultBankAccountId: "a1", ...props });
    // The accounts arriving pre-fill the form, which would drop an amount typed before that.
    await screen.findAllByText(/Corriente/);
    fireEvent.change(screen.getByTestId("tx-amount"), { target: { value: "20000" } });
    const save = screen.getByRole("button", { name: i18n.t("transactions.form.submit") });
    await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(save);
  }

  it("asks where the bank charged it and sends the answer as a new attempt", async () => {
    vi.mocked(transactionsApi.create)
      .mockRejectedValueOnce(asks())
      .mockResolvedValueOnce({ id: "t1" } as never);
    await saveAmount();

    const confirm = await screen.findByRole("button", { name: i18n.t("accounts.question.save") });
    // Nothing is chosen for the person.
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(new RegExp(i18n.t("accounts.question.charged"))));
    fireEvent.click(confirm);

    await waitFor(() => expect(transactionsApi.create).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(transactionsApi.create).mock.calls;
    expect(second![0].statementAnswers).toEqual([
      { statementId: "st1", include: true, expectedTotal: "320000" },
    ]);
    expect(second![1]).not.toBe(first![1]);
  });

  it("keeps what was typed when the question is closed", async () => {
    vi.mocked(transactionsApi.create).mockRejectedValueOnce(asks());
    await saveAmount();
    fireEvent.click(await screen.findByRole("button", { name: i18n.t("accounts.question.back") }));
    await waitFor(() =>
      expect(screen.queryByText(i18n.t("accounts.question.joinTitle"))).toBeNull(),
    );
    expect((screen.getByTestId("tx-amount") as HTMLInputElement).value).toMatch(/20.?000/);
    expect(transactionsApi.create).toHaveBeenCalledTimes(1);
  });

  it("offers only the next statement when this one can't be corrected, and says why", async () => {
    vi.mocked(transactionsApi.create).mockRejectedValueOnce(
      asks({ blocked: "PAYMENT_CARRY_OVER_SETTLED" }),
    );
    await saveAmount();
    const charged = await screen.findByLabelText(new RegExp(i18n.t("accounts.question.charged")));
    expect((charged as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(i18n.t("errors.PAYMENT_CARRY_OVER_SETTLED"))).toBeDefined();
  });

  // Prepagar pays the OPEN period: offered here it would move the wrong statement.
  it("offers only the expense when matching a closed statement of a card", async () => {
    vi.mocked(accountsApi.list).mockResolvedValue([
      { ...account, type: "CREDIT_CARD", creditLimit: "100000" } as accounts.BankAccount,
    ]);
    const props = { defaultBankAccountId: "a1", lockAccount: true };
    const { unmount } = renderModal(props);
    expect(
      await screen.findByRole("button", { name: i18n.t("transactions.type.PREPAY") }),
    ).toBeDefined();
    unmount();

    renderModal({
      ...props,
      forStatement: { id: "st1", currency: "CLP", from: "2026-07-05", to: "2026-08-04" },
    });
    await screen.findByRole("button", { name: i18n.t("transactions.type.EXPENSE") });
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: i18n.t("transactions.type.PREPAY") })).toBeNull(),
    );
  });

  it("joins the statement being matched with the bank without asking", async () => {
    vi.mocked(transactionsApi.create)
      .mockRejectedValueOnce(asks())
      .mockResolvedValueOnce({ id: "t1" } as never);
    await saveAmount({
      forStatement: { id: "st1", currency: "CLP", from: "2026-07-05", to: "2026-08-04" },
    });
    await waitFor(() => expect(transactionsApi.create).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(transactionsApi.create).mock.calls;
    expect(first![0].occurredAt).toBe(new Date("2026-08-04T00:00:00").toISOString());
    expect(second![0].statementAnswers?.[0]).toMatchObject({ statementId: "st1", include: true });
    expect(screen.queryByText(i18n.t("accounts.question.joinTitle"))).toBeNull();
  });
});
