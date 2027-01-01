# FinanceApp — Architecture

Status: **current** (monorepo, branch `001-api-frontend-monorepo`). Authoritative for structure.
Product/domain context lives in [APP_CONTEXT_AND_HISTORY.md](./APP_CONTEXT_AND_HISTORY.md) (its
stack/routing details predate this migration and are historical). The formal spec is in
[specs/001-api-frontend-monorepo/](../../specs/001-api-frontend-monorepo/).

---

## 1. Overview

FinanceApp is a personal-finance tracker built as a **pnpm + Turborepo monorepo** with three
**separately deployable** applications and shared packages:

- **`apps/api`** — NestJS backend, the **sole owner of the database**, exposes a versioned HTTP API.
- **`apps/web`** — Vite + React SPA (the signed-in app, `app.mifik.cl`), consumes the API over HTTP
  only. `noindex`: it is not for search engines.
- **`apps/landing`** — the public site (`mifik.cl`, spec 031): static Astro pages in `/es/…` and
  `/en/…`, rendered at build with no React on arrival; hosts signing in and registering.
- **`packages/*`** — shared contracts (zod), money math (decimal.js), the design system (`ui`), the
  API client (`client`), the shared es/en catalogs (`i18n`), and TS config.

The two apps share one repository but no runtime coupling: they communicate exclusively through a
published HTTP contract. This maximizes maintainability (domain-first layout), scalability
(independent build/deploy/scale), and discoverability (everything for a domain in one place).

```
┌─────────────┐      HTTP /api/v1 (JSON, httpOnly cookies)      ┌──────────────┐
│  apps/web   │ ───────────────────────────────────────────────▶│   apps/api   │
│ Vite + React│ ◀───────────────────────────────────────────────│   NestJS     │
│  (SPA)      │           data + language-agnostic codes         │  (sole DB    │
└─────────────┘                                                  │   owner)     │
        │                                                        └──────┬───────┘
        │ imports (types/values)        imports (types/values)          │ Prisma
        ▼                                                               ▼
   ┌──────────────────────── packages/* ───────────────────┐    ┌────────────┐
   │  contracts (zod+types) · money (decimal.js) · config   │    │ PostgreSQL │
   └────────────────────────────────────────────────────────┘    └────────────┘
```

### Why these choices (rationale)

- **Why split frontend & backend (by service):** clear ownership and security — the backend owns
  data, business rules, and secrets; the browser only ever sees the published HTTP contract (the DB
  and credentials never reach the client). They also have different runtimes and scaling profiles
  (a stateful Node API near the DB vs. static files on a CDN), so each builds, deploys, and scales
  on its own — a frontend fix doesn't redeploy the API. The contract is the only coupling, so either
  side can be rewritten or another client (mobile/CLI) added; business logic is testable without a
  browser and the UI without a database.
- **Why a monorepo (not two repos):** the shared contract (`@finance/contracts`) and money math
  (`@finance/money`) live in one place (no version drift), a contract change plus both consumers
  land in one PR (atomic), and there's one toolchain + CI — while runtime stays fully decoupled. The
  one-way dependency rule keeps `apps/api` + `packages/*` self-contained, so extracting the backend
  to its own repo later is mechanical.
- **Why domain-first (not layer-first):** everything about a domain (e.g. _debts_) lives in one
  folder — you navigate by feature, not by a technical layer scattered across the tree. Adding or
  removing a whole domain is local; the app scales by _number of domains_ instead of growing
  unbounded global `controllers/`/`services/` folders.
- **Why the module/controller/service/repository format:** it's the standard NestJS layering, one
  repeatable skeleton per domain — **controller** = HTTP edge (parse/validate/return), **service** =
  business logic, **repository** = the only place that touches Prisma. That keeps per-user scoping
  auditable in one spot, makes each layer unit-testable, and makes adding a domain mechanical
  (copy the skeleton). Shapes are described once as zod (compile-time safety on both sides); money
  crosses as strings for precision.

## 2. Repository layout

```
finance-app/
├── apps/
│   ├── api/                       # NestJS backend
│   │   ├── src/
│   │   │   ├── main.ts            # bootstrap: global prefix /api/v1, cookies, CORS(credentials), error filter
│   │   │   ├── app.module.ts      # wires infra + all domain modules
│   │   │   ├── domains/<domain>/  # auth, accounts, transactions, installments, debts, savings, investments, import, health
│   │   │   │   ├── <d>.module.ts   # HISTORICAL layout below — every domain now uses the four
│   │   │   │   ├── <d>.controller.ts  #   DDD layers of §12a (domain/application/infrastructure/
│   │   │   │   ├── <d>.service.ts     #   presentation) and these files no longer exist
│   │   │   │   ├── <d>.repository.ts
│   │   │   │   └── <d>.service.spec.ts
│   │   │   └── infra/             # prisma (single client), auth (guard + @CurrentUser), http (error filter + ZodValidationPipe), config
│   │   ├── prisma/                # schema.prisma + seed.ts  (DB lives with the API)
│   │   ├── test/                  # e2e (health)
│   │   └── Dockerfile
│   └── web/                       # Vite + React SPA
│       ├── src/
│       │   ├── main.tsx
│       │   ├── app/               # providers (Query, i18n, Auth), router
│       │   ├── domains/<domain>/  # api/ hooks/ components/ routes/ (+ tests)
│       │   ├── shared/lib/        # apiClient
│       │   └── i18n/              # es.json / en.json (frontend owns translations)
│       ├── Dockerfile + nginx.conf
│       └── vite.config.ts
├── packages/
│   ├── contracts/                # zod schemas + inferred types, one module per domain
│   ├── money/                    # decimal.js money helpers, installment schedule, interest
│   └── config/                   # shared tsconfig.base.json
├── scripts/check-boundaries.mjs  # enforces import boundaries
├── .github/workflows/ci.yml
├── turbo.json · pnpm-workspace.yaml · package.json (workspace root)
└── specs/001-api-frontend-monorepo/   # spec, plan, contracts, tasks
```

### What each folder contains

**Backend `apps/api/src/`**

- `main.ts` — process bootstrap: global prefix `/api/v1`, cookie parser, CORS (credentials), global
  error filter, then `listen`.
- `app.module.ts` — composition root: imports infra modules + every domain module.
- `domains/<domain>/` — one business domain. **This flat description is historical**: since
  specs/009 every domain is split into the four layers documented in §12a (`domain/`,
  `application/`, `infrastructure/`, `presentation/`), with tests under
  `apps/api/test/{unit,integration,e2e}/`. Only `<d>.module.ts` (wiring) survives at the domain root.
- `infra/` — cross-cutting, **not** a business domain: `prisma/` (the single `PrismaService`),
  `auth/` (`JwtAuthGuard` + `@CurrentUser`), `http/` (`AllExceptionsFilter` + `ZodValidationPipe`),
  `config/` (env).
- `common/` — small Nest utilities shared by several domains (pipes/interceptors).
- `prisma/` — `schema.prisma`, migrations, `seed.ts` (the database definition — see below).
- `test/` — e2e tests that bootstrap the Nest app.

**Frontend `apps/web/src/`**

- `main.tsx` — mounts React inside `Providers` + `RouterProvider`.
- `app/` — app shell: `providers.tsx` (Query, i18n, Auth), `router.tsx` (route table), top-level pages.
- `domains/<domain>/` — one business domain on the client: `api/` (typed calls via the shared
  `apiClient` + contracts), `hooks/` (TanStack Query hooks / context), `components/` (presentational),
  `routes/` (screens), plus `*.test.tsx`.
- `shared/` — non-domain reusable code: `lib/` (apiClient, helpers) and UI primitives.
- `i18n/` — the es/en catalogs (the frontend owns translations) + setup.
- `styles/` — global styles.

**`packages/`**

- `contracts/` — zod schemas + inferred types; one module per domain + `common`. The API contract.
- `money/` — decimal.js helpers, installment schedule, interest. Runtime financial math.
- `config/` — shared `tsconfig.base.json`.

**Repo root** — `scripts/` (e.g. `check-boundaries.mjs`), `.github/workflows/` (CI),
`turbo.json` / `pnpm-workspace.yaml` / `package.json` (workspace orchestration), `specs/`, `docs/`,
`.specify/`.

### Where the database models live

- **Persistence model (the database):** `apps/api/prisma/schema.prisma` — the Prisma models, enums,
  and indexes. This is the **single source of truth for the DB**, owned exclusively by the backend;
  migrations and `seed.ts` sit alongside it. The generated Prisma client and its row types are used
  **only inside `apps/api`** (in repositories). The frontend has no access to them.
- **API / contract model (what the frontend sees):** the **zod schemas in `packages/contracts`** —
  the request/response shapes both apps share. They are deliberately **not** the Prisma models;
  services map a Prisma row → a contract DTO (e.g. `Decimal` → money string, `Date` → ISO string),
  so the DB can evolve without breaking the API as long as the mapping is updated.
- **Single import surface for model interfaces:** `packages/contracts/src/models.ts` re-exports
  every entity type (+ its create/update inputs and enums) in one flat place, so any code can do
  `import type { BankAccount, Transaction, Debt } from "@finance/contracts/models"`. This is the
  ergonomic, consistent way to reference model shapes (per-domain zod schemas/namespaces remain
  available from the package root). When you add a domain, add its types there too.
- **Rule of thumb:** change the DB → edit `apps/api/prisma/schema.prisma` + add a migration; change
  what the client receives → edit `packages/contracts` + the service mapping.

## 3. Backend (`apps/api`)

- **Framework:** NestJS 10 (TypeScript, CommonJS). Domain modules map 1:1 to business domains.
- **Per-domain skeleton:** `controller` (HTTP) → `service` (business logic) → `repository` (the
  only place that touches Prisma for that domain). DTO shapes come from `@finance/contracts`.
- **Database ownership:** a single `PrismaService` (`infra/prisma`, `@Global`) is the one DB client.
  The Prisma schema, migrations, and seed live in `apps/api/prisma`. No other app accesses the DB.
- **Validation:** `ZodValidationPipe` validates bodies/queries against zod schemas from
  `@finance/contracts`. (Nest's class-validator is intentionally not used.)
- **Errors:** a global `AllExceptionsFilter` maps everything to `{ error: { code, field? } }` with a
  stable SCREAMING_SNAKE `code` — **never localized prose**. HTTP status is preserved.
- **API surface:** REST under `/api/v1`, namespaced by domain (`/api/v1/accounts`, `/transactions`,
  `/installments`, `/debts`, `/savings`, `/investments`, `/import`, `/auth`). See
  [contracts/api-conventions.md](../../specs/001-api-frontend-monorepo/contracts/api-conventions.md).

## 4. Frontend (`apps/web`)

- **Framework:** Vite + React 18 SPA. Builds to a static bundle deployable to any CDN/static host.
- **API access:** only through `shared/lib/apiClient.ts`, which targets `VITE_API_URL`, sends
  `credentials: "include"` (httpOnly auth cookies), and turns non-2xx responses into
  `ApiRequestError(code, status, field)`.
- **Per-domain layout:** `domains/<domain>/{api,hooks,components,routes}`. Data fetching via
  TanStack Query; routing via react-router; auth via `AuthProvider`/`useAuth` + `RequireAuth`.
- **i18n:** the frontend **owns** the es/en catalogs (`src/i18n`). API error `code`s are mapped to
  `errors.<CODE>` messages client-side. Keys must stay in parity across es/en.

## 4b. Public site (`apps/landing`, spec 031)

- **Astro 7, static output.** Five pages × two languages (`/es/`, `/en/pricing/`, … — English slugs
  in both), each with its own title, description, canonical, `hreflang` and Open Graph image;
  sitemap and robots; the old Spanish addresses (`/precios`, …) and the root redirect with a static
  page that keeps `?query`/`#hash`. React components from `@finance/ui` render **at build only**.
- **On arrival** a page runs ~2 KB of plain script: theme, the phone menu (a native `<dialog>`), the
  header height, and two scripts — `access.ts` and `session.ts`.
- **Access panel on demand:** "Iniciar sesión"/"Crear cuenta" are links to `?acceso=login|registro`;
  a click (or that parameter on load) imports `mountAccessPanel` — React, the forms, and only the
  page language's strings — which signs in against the API and then
  `location.assign(APP_URL + safeReturnPath(volver))`.
- **Session handoff:** the API's httpOnly cookies are `SameSite=Lax` and the three apps share one
  site, so the cookies set by a sign-in on the landing are sent by the app; only a **path** travels
  in the URL (`volver`), never a token. Registration sends the page's `locale`.
- **"Ir a la app":** `session.ts` asks `/auth/me` (renewing once, 2 s timeout) after paint and
  swaps the access actions for a link to the app; any failure leaves them.
- **The app's side:** without a session every address of `apps/web` (including `/login`,
  `/register` and unknown paths) `location.replace`s to the landing's access panel with
  `volver` = path + query + hash (`shared/lib/landingUrl.ts`); signing out ends on the landing home.

## 5. Shared packages (`packages/*`)

- **`@finance/contracts`** — zod schemas + inferred TS types; the single source of truth for the
  API contract. One module per domain (`accounts`, `transactions`, …) plus `common` (`moneyString`,
  `apiError`). Built to `dist` (CJS) for Node/Nest; an `import` export condition points to `src` so
  Vite bundles the TypeScript directly.
- **`@finance/money`** — all monetary math on `decimal.js`: parse/format/sum, `equalPrincipalSchedule`
  (equal-principal amortization, last installment absorbs the rounding remainder), and interest
  helpers (`simpleFutureValue`, `compoundFutureValue`, `simpleInterestAccrued`,
  `nominalAnnualToMonthlyRate`). Returns fixed-scale (4dp) decimal strings.
- **`@finance/ui`** — the design system, source-only: Tailwind preset + `fik.css` tokens, the
  pre-paint theme script, `shared/ui` primitives (overlay family, form fields, button…),
  `ThemeProvider`. Imported by path (`@finance/ui/src/shared/ui/button`).
- **`@finance/client`** — the API client both front ends use: `apiFetch` (silent refresh),
  `authApi`, `passkeyApi`, WebAuthn helpers and `safeReturnPath` (the one return-path rule).
  `configureClient({ baseUrl })` at startup.
- **`@finance/i18n`** — the shared es/en catalogs (`createI18n`) with their parity test; the
  landing adds its own `landing.*` catalog.
- **`@finance/contracts`** also has zod-free entry points for a page that must stay small:
  `@finance/contracts/http` (`API_BASE_PATH`, `IDEMPOTENCY_HEADER`) and `/auth-rules` (RUT check
  digit, age, guardian threshold).
- **`@finance/config`** — shared `tsconfig.base.json`.

**Dependency direction (one-way):** `apps → packages`; `packages` depend on nothing in the repo;
`api ↛ web` and `web ↛ api`. This keeps `apps/api` + `packages/*` a self-contained subset, so the
backend could be extracted to its own repository mechanically.

## 6. Authentication

- Backend issues **JWT access + refresh tokens delivered as httpOnly cookies** (`domains/auth`):
  `POST /auth/register|login|refresh|logout`, `GET /auth/me`. Refresh rotates the pair.
- `JwtAuthGuard` validates the access cookie and attaches the user; `@CurrentUser` injects it.
  Every domain endpoint is scoped to the authenticated `userId` (per-user data isolation).
- Signing in and registering happen on the public site (§4b); the app's `AuthProvider` only reads
  the session from `/auth/me`, and `RequireAuth` sends a signed-out visit to the landing.
- CORS allows every origin in `CORS_ORIGIN` (a comma-separated list: the landing and the app) with
  credentials; passkeys use `PASSKEY_RP_ID` (the shared registrable domain) and accept every listed
  origin. (CSRF protection for cookie auth is a planned hardening.)

## 7. Money & precision

Money never uses JS floats. It crosses the boundary as **decimal strings** (zod `moneyString`),
is computed with `@finance/money` (`decimal.js`), and is persisted as `Prisma.Decimal` at the
schema precision (`Decimal(18,4)` for amounts). Rounding is explicit (banker's rounding, 4dp).

## 8. Tooling, quality gates & boundaries

- **Turborepo** pipelines: `build`, `dev`, `test`, `lint`, `typecheck` (`turbo.json`); root scripts
  delegate to turbo, `--filter` runs a single app.
- **Tests:** Vitest across apps and packages (NestJS e2e via SWC plugin for decorator metadata;
  React via Testing Library + jsdom).
- **Boundaries:** `pnpm check:boundaries` (`scripts/check-boundaries.mjs`) fails the build if
  `apps/web` imports the backend, a DB client or the landing, if `apps/api` imports a front end, if
  `apps/landing` imports the app, the backend or a DB client, or if any `packages/*` imports an app.
- **CI** (`.github/workflows/ci.yml`): install → `check:boundaries` → `turbo typecheck test build`
  (affected-filtered on PRs so each app builds/tests independently).
- **Definition of done:** `check:boundaries`, typecheck, tests, and build all pass.

## 9. Deployment

- **`apps/api`** → Node container (`apps/api/Dockerfile`, built from repo root); serves `/api/v1`.
- **`apps/web`** → static bundle behind nginx (`apps/web/Dockerfile` + `nginx.conf`, SPA fallback);
  configured at build time with `VITE_API_URL` and `VITE_LANDING_URL`.
- **`apps/landing`** → plain static files (`dist/`), configured at build time with `PUBLIC_API_URL`,
  `PUBLIC_APP_URL`, `PUBLIC_SITE_URL`. Requires Node ≥ 22.12 to build. The three must share one
  registrable domain (see `docs/PENDING.md`).
- Each app has its own build/deploy lifecycle (separately deployable).

## 10. Environment

- `apps/api/.env`: `DATABASE_URL`, `PORT`, `CORS_ORIGIN`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
  optional `ALPHA_VANTAGE_API_KEY`, and the optional S3 block for movement attachments
  (`S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`,
  `S3_FORCE_PATH_STYLE`) — absent, attachments answer `503 ATTACHMENTS_UNAVAILABLE` and nothing else
  is affected.
  `CORS_ORIGIN` is a comma-separated list; optional `PASSKEY_RP_ID`.
- `apps/web/.env`: `VITE_API_URL`, `VITE_LANDING_URL`.
- `apps/landing/.env`: `PUBLIC_API_URL` (no `/api/v1`), `PUBLIC_APP_URL`, `PUBLIC_SITE_URL`.
- Secrets are never committed; see each app's `.env.example`.

## 11. Known deferrals

- **Investments live ETF quote** (Alpha Vantage + `EtfPriceCache` 24h TTL) — not implemented; the
  investments domain is CRUD only.
- **Import file upload** — `POST /api/v1/import/transactions` accepts pre-parsed JSON rows;
  multipart/xlsx upload + server-side Excel parsing is deferred.
- **CSRF hardening** for cookie-based auth.

## 12a. Backend DDD + CQRS pattern, one table per domain

**Amendment (2026-07-30, one table = one domain):** the 11 business domains below were split by
table. Every table in `prisma/schema.prisma` owns a folder `src/domains/<table>/` (kebab-case,
matching its `@@map`) and **exactly one adapter may query it** — 22 table-domains, plus `import` and
`health` which own no table. `accounts` became `bank-account` + `card-account` + `card-limit` +
`billing-settings` + `credit-statement`; `reference` became `country` + `currency` +
`country-currency` + `country-identifier-type` + `financial-institution`; `savings` and
`installments` each split into their goal/plan + entry/payment tables; `auth` → `user`,
`wallet` → `wallet-item-dashboard`, `transactions` → `transaction`, and the remaining plurals became
singular. `etf-price-cache` has a folder even though its feature is deferred.
Later features kept adding table-domains the same way; the current list lives in `CLAUDE.md`. The
latest two (specs/040, 2026-11-05) are `trusted-device` (browsers that skip the second factor) and
`mfa-code` (6-digit codes sent through a channel, today email), both `domain/` + `infrastructure/`
leaves composed by `user`. specs/041 (2026-11-05) adds `authenticator-model`, the FIDO Alliance
metadata catalog: global reference data (no `userId`, like `exchange-rate`), replaced as a whole by the
daily maintenance step and loaded into the WebAuthn library to verify a passkey's attestation.

Three rules make that split work without weakening the aggregates:

1. **Aggregate boundaries are unchanged.** `CardAccount`/`CardLimit`/`BillingSettings` are still
   entities of the `BankAccount` aggregate and are only ever written through it — their domains own
   the _table_, never the rules. Same for `InstallmentPayment` under `InstallmentPlan` and
   `SavingsEntry` under `SavingsGoal`. Such a table's folder has only `domain/` + `infrastructure/`.
2. **Reading a table you don't own means composing its port**, never a Prisma `include`:
   `PrismaBankAccountRepository` injects the card/limit/billing-settings/institution ports to hydrate
   an aggregate; `PrismaTransactionRepository` moves the credit pool through
   `BankAccountRepositoryPort.incrementCreditUsedWithTx`. Cross-table atomicity is unchanged — one
   `prisma.$transaction(...)` opened by the handler, with every participant exposing a `*WithTx`
   method that enlists in it.
3. **Two modules per table where needed.** `<table>.data.module.ts` is a leaf: it exports only that
   table's port→adapter binding and imports no other domain. `<table>.module.ts` holds
   handlers/controllers and imports the leaves it reads. Orchestration depends on leaves, never the
   reverse — the only thing keeping the graph acyclic where tables reference each other
   (`transaction` ⇄ `bank-account`, `credit-statement` ⇄ `bank-account`).

Public URLs did not change: `/accounts/:id/credit-statements*` and `/generate-statements` are served
by `credit-statement`'s own Facade, `/countries`, `/currencies` and `/institutions` by theirs.

The rest of this section describes the layer pattern itself, which is unchanged.

### The four layers (`accounts`/`bank-account` is the reference)

**Amendment (2026-07-25, specs/009-ddd-cqrs-architecture):** `apps/api` migrated, domain by
domain, from the flat `module → controller → service → repository` skeleton in §1 to full tactical
DDD + CQRS. `accounts` (specifically its `billing`/credit-statement area) is the reference
implementation. **All 11 domains are migrated (FR-017) — no `*.service.ts`/`*.repository.ts` file
remains under `src/domains/`**; the flat skeleton described earlier in this document is historical.
Mirror `accounts` for any new domain.

Each migrated domain gains **four internal layers** under `src/domains/<domain>/`:

| Layer             | Contains                                                                                                                                                                                                     | Never contains                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| `domain/`         | Aggregates (invariants + lifecycle), State objects, Strategy objects, domain events, repository **ports** (interfaces), custom domain errors                                                                 | Prisma imports, HTTP concerns                  |
| `application/`    | Command/query objects + their handlers (`@nestjs/cqrs`'s `ICommandHandler`/`IQueryHandler`, built on a shared `BaseCommandHandler`/`BaseQueryHandler` Template Method in `src/infra/cqrs/`), event listeners | Prisma imports, business-rule duplication      |
| `infrastructure/` | Prisma repository **adapters** implementing the domain's ports — the ONLY files in the domain allowed to import `@prisma/client`                                                                             | Business rules                                 |
| `presentation/`   | The controller (a thin **Facade**: request → command/query via `CommandBus`/`QueryBus` → response) + Zod DTOs for body/query/**path params** (`ZodParamsPipe`, alongside the existing `ZodValidationPipe`)   | Business rules, direct repository/Prisma calls |

Reference tree (`accounts`, after specs/009):

```
apps/api/src/domains/accounts/
├── accounts.module.ts                  # wires CqrsModule + all 4 layers
├── domain/
│   ├── bank-account.aggregate.ts       # invariants: cardable types, credit-pool rules
│   ├── credit-statement.aggregate.ts   # State pattern: OPEN → PENDING → PAID
│   ├── states/{credit-statement-state,open-state,pending-state,paid-state}.ts
│   ├── billing-eligibility.strategy.ts # Strategy: CREDIT_LINE vs. add-on-card eligibility
│   ├── events/{statement-closed,statement-paid,account-deactivated}.event.ts
│   ├── ports/{bank-account,credit-statement}.repository.port.ts
│   ├── errors.ts
│   └── billing-cycle.ts                # pure date-math helper (unchanged from pre-migration)
├── application/
│   ├── commands/*.command.ts + *.handler.ts   # pay/generate/correct/create/update/... + cards
│   ├── queries/*.query.ts + *.handler.ts       # list-accounts, get-account, list-credit-statements
│   └── events/log-statement-paid.listener.ts   # reference Observer subscriber
├── infrastructure/
│   ├── prisma-bank-account.repository.ts
│   └── prisma-credit-statement.repository.ts
└── presentation/
    ├── accounts.controller.ts
    └── dto/*.params.ts                  # Zod path-param schemas
```

Patterns applied, and why (full rationale in `specs/009-ddd-cqrs-architecture/spec.md` FR-005–FR-014):

- **State** (`CreditStatement`): each lifecycle stage is its own object (`OpenState`/`PendingState`/
  `PaidState`) answering `canClose()`/`canPay()`/`canCorrectAmount()` — the aggregate always
  delegates to `this.state`, never re-implements the check.
- **Strategy** (`BillingEligibilityStrategy`): "is this account/card shape eligible to close its
  period" varies by category (`CreditLineEligibility`/`AddOnCardEligibility`) and is expected to
  grow more categories — a new one is a new class, not an edited `if/else`.
- **Template Method** (`BaseCommandHandler`/`BaseQueryHandler`, `src/infra/cqrs/`): fixes the
  load → handle → persist → publish skeleton; concrete handlers only supply the three
  domain-specific steps. A command is always typed `{ scope: "user"; userId }` or
  `{ scope: "system" }` (the billing cron's `GenerateAllDueStatementsCommand` is the one named,
  typed exception to per-user scoping — every row it touches is still scoped internally).
- **Adapter** (`infrastructure/prisma-*.repository.ts`): implements a `domain/ports/*.port.ts`
  interface; the domain/application layers depend only on the port.
- **Facade** (`presentation/accounts.controller.ts`): translates request → command/query →
  response, nothing else.
- **Observer** (domain events + `@nestjs/cqrs`'s `EventBus`): a state transition worth knowing about
  elsewhere publishes an event (`StatementClosedEvent`/`StatementPaidEvent`/
  `AccountDeactivatedEvent`); listeners (`application/events/*.listener.ts`) subscribe without the
  publisher knowing they exist. **Dispatched synchronously by default** — a failing listener
  surfaces as part of the same request; async is opt-in per listener, only when a reaction can
  genuinely wait (none needed it yet).
- **Decorator** (FR-013, `src/infra/cqrs/handler-logging.interceptor.ts`): logging/timing around a
  command/query dispatch is a NestJS interceptor registered **once** as a global `APP_INTERCEPTOR`
  in `app.module.ts` — it covers every domain's controller, and since each controller is a thin
  Facade that dispatches exactly one command/query, the request span _is_ the handler span. Never
  hand-wrap `CommandBus.execute` and never put a `Logger` call inside a handler or inside
  `BaseCommandHandler.execute`.
- **Cross-aggregate persistence** (FR-020): a business action that inherently spans more than one
  aggregate in one atomic step (paying a statement touches `CreditStatement` + a new `Transaction` +
  `BankAccount`) uses one `prisma.$transaction(...)` inside that handler's own `persist()` override
  (`saveWithTx(tx, aggregate)` on the ports) — a documented pragmatic exception, not
  one-aggregate-per-transaction purity forced past the point of usefulness.
- **Explicitly out of scope** (FR-009/FR-014): Singleton (Nest's DI already provides it), Abstract
  Factory/Prototype (no such need exists here), Proxy (`JwtAuthGuard` already fills that role),
  Composite (no recursive/tree-shaped data in this app).

**Tests** move out of `src/` into `apps/api/test/{unit,integration,e2e}/`, mirroring
`src/domains/<domain>/<layer>/...`:

- `test/unit/**` — aggregates, states, strategies, command/query handlers with **fake ports** (no
  Prisma, no HTTP, no DB connection at all — provable by running `pnpm --filter @finance/api
test:unit` with Postgres stopped).
- `test/integration/**` — Prisma adapters + the cross-aggregate transaction's rollback guarantee,
  against a real test database.
- `test/e2e/**` — full HTTP flows through the Facade controller, behaviorally identical to
  pre-migration (no public API/contract changes — FR-015).

`pnpm --filter @finance/api test:unit` / `test:integration` / `test:e2e` run each tier
independently; `pnpm --filter @finance/api test` runs all three in sequence.

No public HTTP contract or `@finance/contracts` shape changed by this migration — it is a pure
internal reorganization (FR-015). See `.specify/memory/constitution.md` for the corresponding
constitutional principle and `CLAUDE.md`'s `accounts` section for the narrative amendment.

## 12b. Movements: transfers and attachments (specs/010)

**Transfer.** A transfer between two of the user's own accounts is NOT a new `TransactionType`: it is
**two ordinary rows** — an `EXPENSE` on the source and an `INCOME` on the destination — sharing a new
`Transaction.transferGroupId` column. Each account therefore sees its own leg as a normal movement and
every existing mechanism (balance deltas, keyset pagination, filters, the account view) keeps working
untouched.

The price of that choice is that no existing sum excludes a transfer by itself, so the rule is
centralised in ONE named predicate: `EXCLUDE_TRANSFERS` (`transaction/application/queries/transaction-list-filter.ts`),
applied to `GET /transactions/summary`'s `currencyTotals` and `categories`, and mirrored on the web by
`excludeTransfers` in `domains/dashboard/lib/metrics.ts`. The list and the "N movimientos" count do
NOT exclude them — both legs are real rows of the set on screen. **Any new income/expense aggregate
must apply the predicate.**

Rules (`transaction/domain/transfer-policy.ts`): the two accounts must differ, both must be the
user's, the destination is never a `CREDIT_LINE` (settling a credit line is a statement payment, with
its own flow), neither leg carries a `cardId` or a `creditStatementId`, and both amounts are
positive. Currencies are each side's own account currency and are never compared — this app performs
no FX conversion. Endpoints `POST/GET/PATCH/DELETE /transactions/transfers[/:groupId]` (declared
BEFORE `:id` in the Facade). `DELETE /transactions/:id` on one leg deletes the pair; `PATCH` on one
leg answers `409 TRANSFER_EDIT_AS_PAIR`. Every write goes through `saveTransferPair` /
`updateTransferPair` / `removeTransferPair`, each a single `prisma.$transaction` covering both rows
AND both balance deltas — a half-written transfer would be money that vanished.

**Attachments** (domain 22, `transaction-attachment`). Its own table, its own domain, its own four
layers and Facade under `/transactions/:id/attachments`: an attachment has a life of its own (uploaded
and deleted without the movement changing) and its bytes live outside the database. Upload goes
THROUGH the API (`FileInterceptor`, memory storage, 5 MB cap, mimetype filter) because that is the
only place where size, real type and ownership can be checked before anything is written;
`AttachmentPolicy` validates the declared content type AND the file's **magic bytes** (JPEG/PNG/WebP/
PDF), which is what stops an executable renamed to `.pdf`. Reading is delegated to the bucket via a
5-minute signed URL, so the API never proxies bytes.

`ObjectStoragePort` (`put`/`getSignedUrl`/`delete`/`isConfigured`) keeps the S3 client in
`infrastructure/` — the same Adapter rule Prisma follows — so the unit tier uses an in-memory fake and
touches no network. With no bucket configured the port reports `isConfigured() === false` and every
write/read answers `503 ATTACHMENTS_UNAVAILABLE`, while listing still works so the panel renders.
Deleting removes the DB row first and the object AFTER the transaction (a network call must not sit
inside `prisma.$transaction`); a failed remote delete is logged with its key and does not roll the
deletion back — an orphaned object is a cost problem, a row that refuses to be deleted is a
correctness one.

**Web.** The detail and the create/edit form are both `SidePanel`s built from the shared
`shared/ui/detail-row.tsx` primitive: amount as the protagonist, label/value rows, actions pinned at
the foot. The detail pages through the very array the table behind it holds (`panelNavigation`, no
query of its own) and offers Duplicate (a create pre-filled from the movement, dated today). "Balance
after this movement" comes from the API (`balanceAfter`, `application/queries/balances-after.ts`): the
account's balance today minus what its newer movements moved, one window query per page, whatever the
list is filtered by; null on a credit card account. "Projected balance" (`projectedBalance.ts`) is
computed in the browser with `@finance/money`.

## 12c. Idempotent writes: the two-phase protocol (specs/015)

**The problem.** A retry of a money-moving write must never duplicate its effect, but two genuinely
distinct operations that happen to look identical — "two identical coffees" — must both go through.
Constitution Principle VII names three acceptable mechanisms; a natural key over amount/date/account/
description (form b) would silently reject the second coffee, so this app uses form (c): a
client-generated `Idempotency-Key` header, remembered server-side.

**The lock is the unique constraint, not a check before it.** `IdempotencyRecord`
(`domains/idempotency-record`) has `@@unique([userId, key])`. Two concurrent requests carrying the
same key both attempt that INSERT; Postgres lets exactly one through. The repository's `reserve()`
translates the resulting `P2002` into an `EXISTS` result rather than treating it as an error — that
collision IS the mechanism, not a bug to route around.

**Two phases, and the ordering is the entire safety argument** (`specs/015/research.md` §3):

1. **RESERVE** — `reserve(userId, key)` runs in its own transaction. `EXISTS` means a `decideReplay()`
   call on the existing record decides what happens next: **replay** the stored response verbatim (same
   operation, same canonical-JSON SHA-256 request hash — `infra/cqrs/request-hash.ts`), reject with
   `IDEMPOTENCY_KEY_REUSED` (409 — different data under the same key), answer `IDEMPOTENCY_IN_PROGRESS`
   (409 — the original attempt is still running), or **take over** an abandoned reservation once it's
   stale (>60s).
2. **EXECUTE** — the handler's `handleIdempotent()` opens exactly ONE `prisma.$transaction` that covers
   BOTH the real effect (the row insert, the balance delta, the credit-pool decrement, …) AND the call
   to `complete(tx, body, status)`, which stamps the record `COMPLETED` inside that same transaction.

Completing the record in a SEPARATE transaction after the effect's own would look equivalent and is
not: a crash between the two commits leaves the effect applied but the record still `IN_FLIGHT`, and
the next retry — seeing an in-flight record — would apply the effect again. Because completion is
atomic with the effect, `IN_FLIGHT` always means the effect never committed, which is what makes taking
over a stale reservation safe by argument rather than by optimism. `BaseIdempotentCommandHandler`
(`infra/cqrs/base-idempotent-command.handler.ts`) is the Template Method enforcing this shape — it
throws if a concrete handler's `handleIdempotent()` returns without ever calling `complete()`.

**Consequence for handler ownership.** Every protected write needed a `*WithTx(tx, …)` variant of its
repository method, and the _handler_ — not the adapter — now opens the `$transaction`, since it is the
only place that knows about both the effect and the idempotency mark. This moved transaction ownership
out of `saveNew`/`saveTransferPair` (which used to open their own) and into
`CreateTransactionHandler`/`CreateTransferHandler`; `debt`'s four handlers additionally had no
transaction at all before this and now do the full read-mutate-write cycle inside one, using
`findOneForUpdateWithTx` (`SELECT … FOR UPDATE`) — necessary because wrapping only the write left the
_read_ (previously in `loadContext()`, which runs BEFORE the transaction opens) racing across
concurrent requests: 6 simultaneous `register-payment` calls against the same debt advanced the
counter by only 2 until the read moved inside the lock.

**Ten protected operations**: `POST /transactions`, `POST /transactions/transfers`,
`POST /installments`, `POST /installments/:id/payments/:seq/pay`,
`POST /accounts/:id/credit-statements/:id/pay`, `POST /debts/:id/settle`, `POST /debts/:id/unsettle`,
`POST /debts/:id/payments`, `DELETE /debts/:id/payments`, `POST /savings/entries`. A daily cron
(`infra/cron/idempotency-cleanup.cron.ts`) purges attempts past their retention window via the
domain's one `scope: "system"` command, mirroring `billing-generation.cron.ts`.

**Deliberately out of scope**: `POST /import/transactions` (no real caller exists yet — the web import
route is a placeholder) and reloading the page mid-submit (the in-memory key, `useIdempotencyKey`, is
lost — a resubmission is a genuinely new attempt). Both are catalogued in `docs/PENDING.md`.

## 12d. Exchange rates (specs/030)

A new table-domain, `exchange-rate` (`apps/api/src/domains/exchange-rate/`): the daily value of the
observed dollar (`USD`) and the UF (`CLF`) in pesos, **global reference data** (no `userId`; authed,
read-only over HTTP: `GET /exchange-rates`). One row per currency and Chile calendar day, unique on
`(currency, date)`; `valueDate` is the day the source published the value, so `valueDate < date` is a
"dato arrastrado" (derived, never a stored flag).

- **Recording.** `ExchangeRateCron` (a thin trigger in `infra/cron`) dispatches the system command
  `RecordExchangeRatesCommand` every hour from 08:00 to 20:00 America/Santiago, and once at boot (not in
  tests). The dollar of the day is rarely published at 08:00, so the later ticks are how the real value
  replaces a carried one. A failed call writes nothing; only the 20:00 tick copies the last known value
  forward. Writes are one atomic upsert per `(currency, date)` that can only raise `valueDate`.
  The source is a port (`ExchangeRateSourcePort`, adapter `MindicadorSource`, base URL overridable
  with `EXCHANGE_RATE_SOURCE_URL`).
- **Suggestions only.** The web turns a rate into an _editable proposal_ — `convertAmount` in
  `@finance/money`, `useSuggestedAmount`/`useAmountSuggestion` — for a USD statement payment/prepayment,
  a USD→CLP transfer and the "≈ $" of a USD account; the net worth gets one estimated total beside its
  per-currency figures. **No rule of the domain compares amounts of two currencies, and nothing
  converted is persisted unless the person confirmed it** (what the API receives are the two amounts
  they saw).
- **Paying a statement in another currency** (`credit-statement`): two amounts — the statement's own
  and what left the source account in its currency (`chargedAmount`). It writes the source EXPENSE and
  an INCOME settlement on the account's primary card (which must hold a limit in that currency), never
  touches `creditUsed`, re-reads the statement under a row lock, and both movements are read-only in
  Movimientos (`TRANSACTION_LINKED_TO_STATEMENT`).

## 12. Adding a new domain (recap)

1. Add zod schemas + types in `packages/contracts/src/<domain>/` and export from `src/index.ts`.
2. Backend: create `apps/api/src/domains/<domain>/{module,controller,service,repository,spec}` and
   register the module in `app.module.ts`. Scope every query by `userId`; validate with
   `ZodValidationPipe`.
3. Frontend: create `apps/web/src/domains/<domain>/{api,hooks,routes}`, add the route to
   `app/router.tsx`, and add es/en i18n keys.
4. Run `pnpm check:boundaries && pnpm typecheck && pnpm test && pnpm build`.

See the per-app skeletons in [apps/api/README.md](../../apps/api/README.md) and
[apps/web/README.md](../../apps/web/README.md).
