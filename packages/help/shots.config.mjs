// Spec 043 — what `pnpm help:shots` captures and how. Each entry:
//   { id: "<section>/<name>", path, ready, steps?, after?, clip?, phone?: { path?, ready?, steps?, after?, clip? } }
//   - path:  the app address to open (the demo account is signed in);
//   - ready: a selector that must be visible before anything else (the page rendered);
//   - steps: async (page, { phone }) => …, clicks to reach the state to show;
//   - after: a selector that must be visible after the steps (the data or the panel arrived);
//   - clip:  a selector to capture alone instead of the whole screen;
//   - phone: overrides for the phone variants.
// The id is what a page names: `![alt](shot:<id>)`.

/** Every capture runs with the clock stopped here, so "hace 3 días" reads the same on each run. */
const fixedTime = "2026-11-20T15:00:00-03:00";

const help = (screen) => `[data-help-screen="${screen}"]`;

/** Opens the first credit card account of the list and one of its tabs. */
async function openCreditAccount(page, tab) {
  await page.getByText("Mastercard Crédito", { exact: true }).first().click();
  await page.locator(help("accounts.detail.movements")).first().waitFor();
  if (tab) await page.getByRole("tab", { name: tab }).first().click();
}

export default {
  fixedTime,
  shots: [
    {
      id: "dashboard/overview",
      path: "/",
      ready: help("dashboard"),
      after: help("dashboard.wallet"),
      // On a phone the wallet is behind its own tab.
      phone: { after: help("dashboard") },
    },
    { id: "accounts/list", path: "/accounts", ready: help("accounts") },
    {
      id: "accounts/billing",
      path: "/accounts",
      ready: help("accounts"),
      steps: (page) => openCreditAccount(page, "Facturación"),
      after: help("accounts.detail.billing"),
    },
    { id: "transactions/list", path: "/transactions", ready: help("transactions") },
    {
      id: "transactions/new",
      path: "/transactions",
      ready: help("transactions"),
      steps: (page) => page.getByRole("button", { name: "Nuevo movimiento" }).first().click(),
      after: '[role="dialog"]',
    },
    { id: "import/overview", path: "/import", ready: help("import") },
    { id: "installments/list", path: "/installments", ready: help("installments") },
    { id: "debts/list", path: "/debts", ready: help("debts") },
    { id: "recurring/list", path: "/recurring", ready: help("recurring") },
    { id: "savings/overview", path: "/savings", ready: help("savings") },
    { id: "exchange-rates/overview", path: "/exchange-rates", ready: help("exchange-rates") },
    { id: "custom-fields/overview", path: "/custom-fields", ready: help("custom-fields") },
    { id: "templates/overview", path: "/templates", ready: help("templates") },
    { id: "profile/preferences", path: "/profile/preferences", ready: help("profile.preferences") },
    { id: "support/overview", path: "/support", ready: help("support") },
  ],
};
