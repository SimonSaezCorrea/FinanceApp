<!--
Sync Impact Report — 2027-01-01 (amendment 2.15.4)
- Version change: 2.15.3 → 2.15.4 (PATCH: one cron and its writes recorded; no principle changes meaning).
- RECORDED (Principle II): `PayDueStatementsCommand` (specs/045) is another named `scope: "system"`
  exception; it only finds the statements due and dispatches one user-scoped payment per statement.
- RECORDED (Principle VII): `PUT /accounts/:id/autopay` and `PUT …/credit-statements/:statementId/autopay`
  are form (a), absolute state. `PATCH` and `DELETE /transactions/:id` on a movement of a settled
  statement carry the `expectedTotal` the person saw, compared with the statement locked: a repeat
  finds another total and is refused (`STATEMENT_CHANGED`).
- Templates: no change.
-->
<!--
Sync Impact Report — 2027-01-01 (amendment 2.15.3)
- Version change: 2.15.2 → 2.15.3 (PATCH: one field recorded; no principle changes meaning).
- RECORDED (Principle VII): `POST /accounts/:id/credit-statements/:statementId/prepay` stays form (c)
  (op `creditStatement.prepay`); its new `target` (`CURRENT`/`NEXT`) is part of the request hash. A
  `NEXT` prepayment is handed to the following period in the transaction that closes the open one.
- Templates: no change.
-->
<!--
Sync Impact Report — 2027-01-01 (amendment 2.15.2)
- Version change: 2.15.1 → 2.15.2 (PATCH: one cron and one write recorded; no principle changes meaning).
- RECORDED (Principle II): `RecordDueRecurringExpensesCommand` is another named `scope: "system"`
  exception; it only finds the series due and dispatches one user-scoped command per movement.
- RECORDED (Principle VII): a fixed expense's due date is recorded once by a conditional UPDATE on
  `recurring-expense.autoRecordedThrough` inside the movement's own transaction. `POST /debts` is
  form (c) (op `debt.create`); the key is mandatory when `movementAccountId` moves money.
- Templates: no change.
-->
<!--
Sync Impact Report — 2026-12-27 (amendment 2.15.1)
- Version change: 2.15.0 → 2.15.1 (PATCH: runtime version).
- RECORDED (Technology & Operational Constraints): the runtime moves from Node 22 (supported until
  April 2027) to Node 24 LTS (until April 2028) in both Dockerfiles, CI and the deploy workflows.
- Templates: no change.
-->
<!--
Sync Impact Report — 2026-12-13 (amendment 2.15.0)
- Version change: 2.14.0 → 2.15.0 (MINOR: the `category` table gains an owner).
- RECORDED (Principle II): `category` is no longer purely global reference data (specs/044). A row with
  `userId = NULL` is the shared catalogue; a row with a `userId` is one person's OWN category (name,
  icon, type), private to them and deleted with their account. The adapter is the only place that applies
  the owner filter (`userId IS NULL OR userId = :me`); `CategoryLookupPort.findById` and
  `CategoryRepositoryPort.findAll` take the `userId`, and a category of someone else answers
  `CATEGORY_NOT_FOUND`, indistinguishable from a missing one. `assertSelectableCategory` verifies the
  ownership of every `categoryId` accepted from a body (movements, plans, series, templates, imports).
- RECORDED (Principle VI): deleting a category with reassignment touches the four tables that store a
  `categoryId` only through each domain's own narrow port (`category-usage.port`), in one transaction
  opened by the `category` handler. No new table, so the 41-table count is unchanged.
- RECORDED (Principle VII): create = form (b) (unique `(userId, nameKey)`, 30 cap under a per-person
  advisory lock); update = form (a) (absolute state); delete = form (a) (the locked row is terminal).
- Templates: no change; `plan-template.md` unchanged.
-->
<!--
Sync Impact Report — 2026-11-21 (amendment 2.14.0)
- Version change: 2.13.0 → 2.14.0 (MINOR: a shared package and two dev dependencies are added).
- RECORDED (Technology & Operational Constraints): source-only package **`@finance/help`** (spec 043):
  the usage guide (Guía de uso de mifik) as one Markdown page per app section and language
  (`packages/help/pages/<section>/{es,en}.md`) plus real screenshots in four variants
  (`shots/<section>/<name>/{desktop,phone}-{light,dark}.webp` + `shots/manifest.json`). ONE parser and
  renderer (`marked`) for the public site (`/es/ayuda/`, `/en/help/`) and the app (`/help` and a "?"
  side panel on each screen), so both say the same thing. Entries: `@finance/help` (light registry),
  `/render`, `/lazy` (app), `/site` (public site), `/slugs.mjs` (astro.config). Its catalog test
  refuses incomplete content (a missing translation, screenshot variant or anchor) naming the file.
- RECORDED (dev-only dependencies of `@finance/help`): **`playwright`** (Chromium) and **`sharp`**
  (PNG → WebP) for `pnpm help:shots`, which captures the screenshots from the app running on THIS
  machine with the demo account only; it refuses any address that is not localhost. Neither reaches
  a build.
- RECORDED (Principle VII, form a): `User.helpSeenSections` (migration
  `20261121024237_help_seen_sections`, expand only) + `POST /auth/me/help/seen` — one conditional
  `array_append` UPDATE, never a read-modify-save of the array.
- Templates: none changed.

Sync Impact Report — 2026-11-20 (amendment 2.13.0)
- Version change: 2.12.0 → 2.13.0 (MINOR: a table is added and a retention exception is recorded).
- AMENDED Principle VI title and Principle VIII: 39 → 41 tables — `movement-template` (specs/037)
  was already in the schema and missing from the count; `support-message` (specs/042): what a person
  writes to the team from the app ("Ayuda y sugerencias"), with type, subject, text, status (changed
  by the team outside the app; `answeredAt` set by a database trigger) and optional technical data
  that never carries amounts. It reads other tables only through narrow ports (`SessionDevicePort`,
  `UserContactPort` from the new leaf `user.data.module.ts`, and the idempotency reservations).
- RECORDED (Principle VII): `POST /support/messages` is form (c) (`Idempotency-Key`,
  `supportMessage.create`); the daily limit (5 in 24 h) counts that operation's reservations inside
  the effect's transaction, so a retry never counts twice and deleting a message returns no quota.
  `DELETE /support/messages/:id` is form (a).
- RECORDED (privacy, against amendment 2.6.4 "deleting the account always deletes everything"): the
  ONE exception is PRODUCT support messages (bug reports, change requests, ideas). On deleting the
  message or the account they lose every link to the person (`userId` null; the row never held a
  name, email, RUT or IP) and are kept to improve the product (legitimate interest, declared in the
  privacy policy 2026-11-20). HELP messages (support, other) are deleted, and also 6 months after
  being answered. The team's email copy at contacto@mifik.cl is deleted once answered or within 12
  months (a manual duty, declared in the policy).

Sync Impact Report — 2026-11-14 (amendment 2.12.0)
- Version change: 2.11.1 → 2.12.0 (MINOR: a table is added; no principle text changes meaning).
- AMENDED Principle VI title and Principle VIII: 38 → 39 tables — `storage-deletion` (security run-3):
  object-storage keys of attachment rows that were deleted, queued by a database trigger on
  `transaction-attachment` (its own delete or any cascade), deleted by the maintenance cron. Global,
  no `userId`; rows written by the database get a UUID v7 from the `fik_uuid_v7()` SQL function.
- RECORDED (Principle VII): the purge is form (a) — an object is deleted, then its queue row; an S3
  delete is idempotent, so a retry after a failure deletes nothing twice.

Sync Impact Report — 2026-11-07 (amendment 2.11.1)
- Version change: 2.11.0 → 2.11.1 (PATCH: product rename "fik" → "mifik", matching the domain;
  the public site's Spanish home is served at the root `/` instead of a 302 by language, `/es/` is
  a 301 to it and the Cloudflare Pages Function is gone; no principle text changed).

Sync Impact Report — 2026-11-05 (amendment 2.11.0)
- Version change: 2.10.0 → 2.11.0 (MINOR: a table is added; no principle text changes meaning).
- AMENDED Principle VI title and Principle VIII: 37 → 38 tables — `authenticator-model` (specs/041):
  the FIDO Alliance metadata catalog, global reference data with no `userId` (like `exchange-rate`),
  one row per AAGUID; the AAGUID is a business identifier in its own unique column, never the PK.
- RECORDED (Principle VII): replacing the catalog is form (b) (only a strictly greater catalog
  number replaces it, under a table lock); marking compromised passkeys is form (a) (conditional
  `compromisedAt IS NULL`; sessions closed and notices sent only for what a run marked).
- RECORDED (Principle II): `session.passkeyId` is written by the server from a passkey already
  verified as the caller's own; never from a request body.
- Templates: none changed.

Sync Impact Report — 2026-11-05 (amendment 2.10.0)
- Version change: 2.9.2 → 2.10.0 (MINOR: two tables are added; no principle text changes meaning).
- AMENDED Principle VI title and Principle VIII: 35 → 37 tables — `trusted-device` (browsers that
  skip the second factor for 30 days; only the SHA-256 of the cookie token is stored) and `mfa-code`
  (6-digit second-factor codes by channel, stored as an HMAC keyed by HKDF of
  `MFA_ENCRYPTION_KEY`), both `domain/` + `infrastructure/` leaves composed by `user` (specs/040).
- RECORDED (Principle VII): `POST /auth/me/mfa/recovery-codes` is form (a) (it consumes the
  session's step-up with a conditional update inside its transaction); code issuing is form (b)
  (partial unique index: one active code per account and purpose); `DELETE
  /auth/me/mfa/trusted-devices/:id` is form (a).
- RECORDED (Principle II): trusted devices are deleted scoped by `userId`; a cookie of another
  account never skips this account's second factor.
- Templates: none changed.

Sync Impact Report — 2026-11-03 (amendment 2.9.2)
- Version change: 2.9.1 → 2.9.2 (PATCH: a convention is recorded; no principle changes meaning).
- RECORDED: Novedades (spec 038) are grouped by VERSION — one production deploy that published
  records, `v1.N`, tagged in git by deploy.yml's `release-tag` job with the deploy's day. Record
  folders carry no date (`releases/<slug>/`); builds read the tags (packages/release-notes/
  scripts/versions.mjs). The account keeps the newest version seen (`User.releaseNotesSeenVersion`,
  migration `20261102120000_release_notes_seen_version`). A version is a business identifier, never
  a row id (Principle VIII).

Sync Impact Report — 2026-11-02 (amendment 2.9.1)
- Version change: 2.9.0 → 2.9.1 (PATCH: a dependency is recorded; no principle changes meaning).
- RECORDED (Principle V): Better Stack via a Vector container for server logs (no npm dependency).
- RECORDED (Principle V): `@sentry/react` (apps/web, loaded on demand) for browser error reports and
  dev-only `@sentry/vite-plugin` for source maps, which never reach Cloudflare Pages. Sentry is added
  to the published privacy policy as a processor (policy version 2026-11-02).

Sync Impact Report — 2026-11-01 (amendment 2.9.0)
- Version change: 2.8.2 → 2.9.0 (MINOR: a table is added; no principle text changes meaning).
- AMENDED Principle VI title and Principle VIII: 34 → 35 tables — `account-credit-limit`
  (specs/039): a credit card account's credit in a currency other than its own, an entity of the
  `BankAccount` aggregate with its own leaf data module and one adapter.
- RECORDED (Principle VII): `POST /accounts/:id/cards/:cardId/make-primary` is form (a) (absolute
  state); `POST /accounts/:id/cards/:cardId/replace-primary` is form (c) (`Idempotency-Key`, op
  `card.replacePrimary`) because it can create a card; both read the account row `FOR UPDATE` and a
  partial unique index keeps one primary per account.
- RECORDED (Principle II): `replacement.cardId` is verified against the account aggregate loaded for
  the caller, inside the locked transaction, before any write.
- RECORDED (Principle VIII): the migration's backfill mints UUID v7 ids in SQL with a session-only
  function (same generator as 20261011021405_account_emails).
- Templates: none changed.

Sync Impact Report — 2026-10-25 (amendment 2.8.2)
- Version change: 2.8.1 → 2.8.2 (PATCH: no principle text changed).
- ADDED operational rule: the API is never indexed — it serves `robots.txt` with `Disallow: /` and
  marks every response `X-Robots-Tag: noindex, nofollow` (`infra/http/no-index.ts`), since the
  `mifik.cl` Search Console domain property covers `api.mifik.cl`.
-->
<!--
Sync Impact Report — 2026-10-25 (amendment 2.8.1)
- Version change: 2.8.0 → 2.8.1 (PATCH: no principle text changed; specs/035 guides section).
- ADDED: the public site has a content collection (Astro core, no new dependency) for the guides;
  publishing a guide is adding its Markdown files, validated at build. The guides section is a
  third exception to "English slugs in both languages" (`/es/guias/`), after the indicator pages
  and the simulator (branch 034).
-->
<!--
Sync Impact Report — 2026-10-24 (amendment 2.8.0)
- Version change: 2.7.1 → 2.8.0 (MINOR: two table-domains added; specs/036 custom fields).
- ADDED table-domains `custom-field` (four layers; the `CustomField` aggregate owns type, options,
  scope and default) and `transaction-field-value` (domain + infrastructure only; values written only
  after the aggregate validated them). Table count 32 → 34 (Principles VI, VIII).
- CLARIFIED Principle VI with its first filter that crosses domains: `transaction` never reads
  `transaction-field-value`; a filter by a custom field reaches it as a set of ids resolved by that
  domain's port. A Prisma relation filter (`some`/`none`) or a raw `EXISTS` across the two would be a
  violation.
- Principle VII applied per endpoint in specs/036 research R9: bulk assignment and "Transferir
  pendientes" use form (c); one movement's values form (b) on `@@unique([transactionId,
  customFieldId])`; the undo of a bulk assignment is a compare-and-set (a).
-->
<!--
Sync Impact Report — 2026-10-23 (amendment 2.7.1)
- Version change: 2.7.0 → 2.7.1 (PATCH: operational; no principle text changed).
- ADDED: the Banco Central de Chile's statistics API (BDE) is the primary exchange-rate source,
  mindicador.cl the fallback; optional env var `BCCH_API_TOKEN` (valid one year, Parameter Store
  `/fik/prod/BCCH_API_TOKEN`). Public pages attribute the data to the Bank as its property (BDE terms).
- ADDED: carried exchange-rate days of the last week are repaired from the source's history; the
  cron ticks hourly 08:00–20:00 Chile again; source calls are retried (fetch-json.ts).
- ADDED convention: `.env.example` lists every variable uncommented (optional ones empty).
-->
<!--
Sync Impact Report — 2026-10-21 (amendment 2.7.0)
- Version change: 2.6.5 → 2.7.0 (MINOR: Principle II gains a named exception; specs/033 public
  exchange rates).
- AMENDED Principle II: a read-only `GET` of GLOBAL reference data — a table with no `userId`, whose
  rows describe no person — MAY be public (no `JwtAuthGuard`) when it lives on its own route under
  `/public/…`, reads no cookie, writes nothing and returns nothing about any account. The only such
  route is `GET /public/exchange-rates` (the daily dólar observado and UF, same query and handler as
  the authed `GET /exchange-rates`, which keeps its guard). Auth flows that must run without a
  session (`/auth/login`, `/auth/session`, password reset…) were already public and are unchanged.
- ADDED (close of specs/033): a scheduled workflow (`.github/workflows/landing-rates.yml`) rebuilds and
  uploads ONLY the public site from `main` twice a day, so the indicator pages' HTML carries the
  value of the day; it fails instead of publishing when the API can't be read
  (`EXCHANGE_RATES_REQUIRED=true`). Build-time env vars `EXCHANGE_RATES_SNAPSHOT`/
  `EXCHANGE_RATES_REQUIRED` (declared in `turbo.json`). Zod-free entry points
  `@finance/contracts/exchange-rate-rules` and `@finance/money/rate-format`. The four indicator pages
  are the one exception to the public site's "English slugs in both languages" (their address is the
  search). No new dependency, no schema change.

Sync Impact Report — 2026-10-15 (amendment 2.6.5)
- Version change: 2.6.4 → 2.6.5 (PATCH: one nullable column, `Transaction.settlementPairId`
  (expand-only, backfilled), and `POST`/`DELETE /accounts/:id/credit-statements/:id/transfer`; no
  principle text changed).
- Spec 028 US3 (transfer an overdue foreign statement to pesos, and undo it — Principle I: the undo
  applies the same `transferReversal` the confirmation shows); undoing a USD prepayment; a short USD
  payment's carry-over counted in the limit's usage; paying a statement checks the source account's
  prepaid/overdraft rules. Both new writes are idempotent by form (c).

Sync Impact Report — 2026-10-14 (amendment 2.6.4)
- Version change: 2.6.3 → 2.6.4 (PATCH: no principle text changed).
- Deleting an account always deletes everything: the opt-in "keep an anonymized history"
  (`keepHistory: true`) is removed — it kept pseudonymized personal data with no legal basis.
  `keepHistory` stays optional and ignored in the contract for old clients (expand/contract).
  Privacy policy version 2026-10-14. The 18-year guardian threshold is kept as an accepted risk.

Sync Impact Report — 2026-10-14 (amendment 2.6.3)
- Version change: 2.6.2 → 2.6.3 (PATCH: local git hooks enforce gates that already existed; no
  principle text changed).
- Husky + lint-staged: pre-commit (no commits on `main`, no real `.env`, `schema.prisma` only with
  its migration, Prettier on staged files, `check:boundaries`), commit-msg (Conventional Commits,
  header ≤ 120), pre-push (`main` only receives commits already on `dev`; lint + typecheck of what
  changed). Tests stay in CI.

Sync Impact Report — 2026-10-12 (amendment 2.6.2)
- Version change: 2.6.1 → 2.6.2 (PATCH: two nullable `debt` columns, `paidAmount` and
  `writtenOffAt`, and `POST /debts/:id/write-off` + `/reinstate`; no principle text changed).
- A debt payment takes the amount that really arrived (`payDebtSchema.amount`): a short one
  leaves the rest pending, `paidInstallments` is derived from `paidAmount`. A legacy row (null
  `paidAmount`) derives it from the counter, so the migration is expand-only. Write-off/reinstate
  move no money and are retry-safe by form (a) (`DEBT_WRITTEN_OFF`/`DEBT_NOT_WRITTEN_OFF`).

Sync Impact Report — 2026-10-11 (amendment 2.6.1)
- Version change: 2.6.0 → 2.6.1 (PATCH: one nullable column, `User.onboardingClosedAt`, and
  `POST /auth/me/onboarding/close` — the first-steps guide closed on the account, not the browser;
  idempotent by form (a): closing again keeps the first date. No principle text changed).

Sync Impact Report — 2026-10-11 (amendment 2.6.0)
- Version change: 2.5.4 → 2.6.0 (MINOR: two new table-domains and a new cross-cutting module;
  specs/032 account and security emails).
- ADDED: table-domains **`user-email`** (31st; the account's address registry — one PRIMARY, at most
  one PENDING, history PAST; partial unique indexes; `User.email`/`emailVerified` mirror the
  primary and are written by the user adapter in the same transaction) and **`email-token`**
  (32nd; email links stored ONLY as a SHA-256 hash, consumed by a
  conditional UPDATE — Principle VII form (a) — and at most one active per account and purpose, a
  partial unique index — form (b)). Both are minimal domains with no `presentation/`, composed by
  `user`.
- ADDED: cross-cutting `apps/api/src/infra/email/` (`EMAIL_SENDER` port; Resend over native
  `fetch` only when `NODE_ENV=production` AND `RESEND_API_KEY`; disabled otherwise — nothing is
  sent, link endpoints answer `503 EMAIL_UNAVAILABLE`). New env vars
  `RESEND_API_KEY`, `PUBLIC_SITE_URL`, `EMAIL_FROM`, `EMAIL_REPLY_TO`.
- CHANGED Principle VIII count: **32 tablas** (the two above plus `exchange-rate`, which the
  body never counted; it said 29).
- RULE recorded (Principle II): a public endpoint that could reveal whether an account exists
  (`POST /auth/password/forgot`) answers identically for every input and does its work after
  responding. A security notice goes only to a CONFIRMED address and never fails the action.

Sync Impact Report — 2026-10-10 (amendment 2.5.4)
- Version change: 2.5.3 → 2.5.4 (PATCH: deployment target defined; no principle text changed).
- ADDED: production runs on Cloudflare Pages (landing, app) and AWS São Paulo (API on EC2 behind
  Caddy, RDS PostgreSQL 16, private), deployed by GitHub Actions through OIDC + SSM; only
  Cloudflare can reach the origin (security group + Authenticated Origin Pulls). See docs/DEPLOY.md.

Sync Impact Report — 2026-10-10 (amendment 2.5.3)
- Version change: 2.5.2 → 2.5.3 (PATCH: operational workflow; no principle text changed).
- CHANGED: schema changes move from `prisma db push` to Prisma MIGRATIONS
  (`apps/api/prisma/migrations/`, baseline `20261010000000_init`); CI applies them with
  `migrate deploy` and fails when `schema.prisma` and the migrations disagree. Production deploys
  with `db:deploy` (`migrate deploy` + catalogue-only seed, which never creates the demo user on a
  database that is not local).

Sync Impact Report — 2026-10-10 (amendment 2.5.2)
- Version change: 2.5.1 → 2.5.2 (PATCH: the optional local MaxMind geolocation source,
  `GEOIP_DB_PATH` and the `maxmind` dependency are removed; IPinfo is the only source of a
  session's country; no principle text changed).

Sync Impact Report — 2026-10-10 (amendment 2.5.1)
- Version change: 2.5.0 → 2.5.1 (PATCH: product rename "Cuadra" → "fik", domain `mifik.cl` /
  `app.mifik.cl`; new brand mark "Cuaderno" and a handwritten wordmark font, `@fontsource/caveat-brush`,
  web + landing; no principle text changed).

Sync Impact Report — 2026-10-09 (amendment 2.5.0)
- Version change: 2.4.0 → 2.5.0 (MINOR: the target architecture gains a third app and three shared
  packages; Principle III's catalog location is redefined; specs/031 separate public site).
- AMENDED Principle III (i18n parity): the catalogs no longer live in `apps/web`. Shared strings are
  in `packages/i18n/src/{es,en}.json` (`@finance/i18n`), consumed by the app AND the public site; the
  public site's own `landing.*` strings are in `apps/landing/src/i18n/{es,en}.json`. Each catalog pair
  has its own parity test. Navigation wording updated: the app routes with react-router; the public
  site is static pages under `/es/…` and `/en/…`.
- AMENDED "Target architecture": three separately deployable apps — `apps/api`, `apps/web` (the
  signed-in app, `app.mifik.cl`, not indexed) and **`apps/landing`** (the public site, `mifik.cl`,
  Astro static) — plus source-only packages **`@finance/ui`** (tokens, Tailwind preset, theme,
  breakpoints, shared primitives and the overlay family), **`@finance/client`** (HTTP client, WebAuthn
  helpers, auth calls, the return-path rule) and **`@finance/i18n`**. One-way deps extended:
  `landing ↛ web/api`, `web ↛ landing`, enforced by `check:boundaries`.
- AMENDED "Breakpoint stages" and "One overlay family": their single sources moved to `@finance/ui`
  (`breakpoints.ts`, `src/shared/ui/overlay/`). The public site's phone menu is a native `<dialog>`
  (it opens on every page load, where loading React would defeat the site's purpose); everything the
  public site renders with React (the access panel) still uses the overlay family.
- ADDED (close of specs/031): approved libraries for the public site — **Astro**, `@astrojs/react`
  (React rendered at build, never hydrated on arrival), `@astrojs/sitemap`, and dev-only
  `@astrojs/check` and `@resvg/resvg-js` (Open Graph images); environment variables `CORS_ORIGIN` as
  a comma-separated list, optional `PASSKEY_RP_ID`, `VITE_LANDING_URL` (web) and `PUBLIC_API_URL`/
  `PUBLIC_APP_URL`/`PUBLIC_SITE_URL` (landing); the build runtime moves to **Node 22** (Astro needs
  ≥ 22.12; CI updated). `@finance/contracts` gains zod-free entry points (`/http`, `/auth-rules`) so
  the access panel loads small. Registration accepts an optional `locale` (FR-010a).
- ADDED (2026-10-09, after a Lighthouse pass): approved dependency **`compression`** (api, gzip for
  every response); `GET /auth/session` (always 200 `{ signedIn }`) for the public site's "Ir a la
  app". No principle text changed.
-->
<!--
Sync Impact Report — 2026-10-08 (amendment 2.4.0)
- Version change: 2.3.19 → 2.4.0 (MINOR: a normative clause of "Technology & Operational Constraints"
  is materially amended; specs/030 exchange rates).
- AMENDED: MVP-scope clause (c). It said the UF "gets no approximate CLP hint, because there is no
  FX source". Spec 030 adds a daily exchange-rate table (dólar observado and UF, from mindicador.cl),
  so the premise is gone: a UF amount may enter the net worth's single estimated total, labelled as an
  estimate with its value date. Unchanged: a UF account shows no per-account CLP hint, the UF is never
  a payment/transfer suggestion, and no conversion is persisted unless the person confirmed it.
- ADDED: table-domain **`exchange-rate`** (30th; global reference data, no `userId`, authed and
  read-only over HTTP — same treatment as `currency`): the daily dólar observado (`USD`) and UF (`CLF`)
  in pesos, one row per currency and Chile calendar day, `@@unique([currency, date])`; `valueDate` makes
  a carried value derivable (`valueDate < date`) instead of a stored flag. Its only writer is the system
  command `RecordExchangeRatesCommand` (`scope: "system"`, a named exception to Principle II like the
  other crons), dispatched hourly 08:00–20:00 America/Santiago by `ExchangeRateCron` and once at boot.
  Idempotency (Principle VII) is form (b): an atomic upsert on the natural key that can only raise
  `valueDate`. Identifier (Principle VIII): UUID v7.
- CLARIFIED the old "this app has no FX / does not convert" statements (Principle I's neighbours, the
  transfer and statement rules, `docs/PENDING.md`): the app MAY now SUGGEST a conversion — an editable
  proposal derived from the recorded rate (`convertAmount` in `@finance/money`, the ONE implementation) —
  but **no rule of any domain compares or validates amounts of two currencies, and nothing converted is
  persisted unless the person confirmed the figure they saw.** `TransferPolicy`, `MovementPolicy` and the
  payment rules still never compare the two sides.
- ADDED behavior (not a new principle): paying or prepaying a statement in ANOTHER currency than its
  account's (specs/030, absorbing 028 US2) takes two amounts (`amount` in the statement's currency,
  `chargedAmount` in the source account's), writes the source EXPENSE plus an INCOME settlement on the
  account's PRIMARY card (it must hold a limit in that currency), never touches `creditUsed`, and
  re-reads the statement under a row lock inside the transaction (the precedent of specs/019 R8).
-->
<!--
Sync Impact Report — 2026-10-07 (amendment 2.3.19)
- Version change: 2.3.18 → 2.3.19 (PATCH: one write endpoint's behavior and one scheduled job; no
  principle text changed).
- CHANGED: `PATCH /accounts/:id/credit-statements/:statementId/dates` on the OPEN period now
  schedules the close (`CreditStatement.plannedCloseAt`) instead of refusing; it closes nothing.
  Absolute state, so a replay converges (Principle VII form (a)).
- ADDED: hourly `StatementGenerationCron` → `GenerateScheduledStatementsCommand`
  (`scope: "system"`, a named exception to Principle II like the other crons), which dispatches the
  per-user `GenerateStatementsCommand` for each account whose scheduled close has arrived.
-->
<!--
Sync Impact Report — 2026-10-07 (amendment 2.3.18)
- Version change: 2.3.17 → 2.3.18 (PATCH: a validation removed from two write endpoints; no
  principle text changed).
- CHANGED: `POST /accounts/:id/generate-statements` and `PATCH …/credit-statements/:id/dates`
  accept dates in the future (`STATEMENT_CLOSE_IN_FUTURE` removed). Retry-safety unchanged
  (form (a): a replay overlaps the close it just recorded). Movements dated inside a period whose
  close is still ahead link to it, not to the open one.
-->
<!--
Sync Impact Report — 2026-10-07 (amendment 2.3.17)
- Version change: 2.3.16 → 2.3.17 (PATCH: one write endpoint extended; no principle text changed).
- CHANGED: `POST /import/template` (+ `/preview`) — template v2 gains a `mode`: `MERGE` (as before)
  or `REPLACE`, which deletes every account, card and record of the user and rebuilds them from
  the file, in the SAME transaction as the import and its idempotency record (Principle VII form
  (c), operation `import.template` unchanged). Each table is emptied through its own port's new
  `deleteAllForUserWithTx` (Principle VI), and counted for the preview with `countForUser`.
- IDENTIFIERS (Principle VIII): accounts/cards the file defines carry a browser-minted UUID v7 as a
  TEMPORARY key only; the API creates the rows with ids of its own (`generateRowId`) and translates
  every reference. A client-sent id is never stored as a PK.
-->
<!--
Sync Impact Report — 2026-10-07 (amendment 2.3.16)
- Version change: 2.3.15 → 2.3.16 (PATCH: one write endpoint added; no principle text changed).
- ADDED: `PATCH /accounts/:id/credit-statements/:statementId/dates` (edit a generated statement's
  start/close/due date). Retry-safe by form (a)/absolute state: it writes the dates themselves, so
  replaying the same body converges to the same rows.
-->
<!--
Sync Impact Report — 2026-10-06 (amendment 2.3.15)
- Version change: 2.3.14 → 2.3.15 (PATCH: one write endpoint changed, one column, one cron
  removed; no principle text changed).
- CHANGED: `POST /accounts/:id/generate-statements` now takes the statement's dates
  (`accounts.generateStatementSchema`: periodStart/closedAt/dueDate) instead of deriving them from
  `BillingSettings`; new column `CreditStatement.dueDate`. Retry-safety (Principle VII) is form (a):
  replaying the same dates is refused with `STATEMENT_PERIOD_OVERLAPS`.
- REMOVED: the daily billing cron (`GenerateAllDueStatementsCommand`, the last `scope: "system"`
  command in `credit-statement`) and the billing-cycle configuration UI — deferred, see
  `docs/PENDING.md` (Cuentas — facturación, punto 0).
-->
<!--
Sync Impact Report — 2026-10-06 (amendment 2.3.14)
- Version change: 2.3.13 → 2.3.14 (PATCH: a routing convention and a wording fix; no principle's
  meaning changed).
- ADDED (specs/029, frontend only): a settings-style view gets one route per section under its
  base path (`/profile`, `/profile/personal|security|preferences|privacy`, unknown child → the
  base), and decides two panes vs. list → screen by its OWN measured width
  (`PROFILE_PANES_MIN_WIDTH` = 820, via `useElementWidth`), never a viewport breakpoint — the same
  container-width rule `CLAUDE.md` already states. Its status lines/pending counts come from pure,
  tested functions (`domains/profile/lib/profileStatus.ts`). No API, schema or contract change.
- FIXED (Principle III wording): it still named `messages/*.json` and `@/i18n/navigation` from the
  retired Next.js app. Now names the real catalogs (`apps/web/src/i18n/{es,en}.json`), the parity
  test that enforces them, and react-router links. Same rule, same strength.
-->
<!--
Sync Impact Report — 2026-10-06 (amendment 2.3.13)
- Version change: 2.3.12 → 2.3.13 (PATCH: one write path hardened, two columns; no principle text
  changed).
- ADDED: login by RUT + password is rate-limited like the second factor — 5 consecutive wrong
  passwords lock the account for 15 minutes (`LOGIN_LOCKED`, 429), during which the right password
  is refused too. New `User.loginFailedAttempts` / `loginLockedUntil` (`db push`, defaults 0/null),
  separate from the MFA counter. The check and the counter update run on the user row locked with
  `SELECT … FOR UPDATE` in one `$transaction` (same shape as `VerifyMfaLoginHandler`), proven by an
  integration test: 5 concurrent wrong passwords count 5. Failed attempts are logged with only the
  RUT's last 4 characters.
-->
<!--
Sync Impact Report — 2026-09-27 (amendment 2.3.12)
- Version change: 2.3.11 → 2.3.12 (PATCH: a limit and a write endpoint; no principle text changed,
  no schema change).
- ADDED: the dashboard wallet holds at most 4 entries (`WALLET_FULL`), and `PUT /wallet` replaces
  it whole, in order. **Principle II**: every account/card in the body is ownership-verified before
  anything is written. **Principle VII**: form (b)-like — the final state is a function of the
  body alone (delete + recreate in one `$transaction`), so a retry leaves the same wallet.
-->
<!--
Sync Impact Report — 2026-09-27 (amendment 2.3.11)
- Version change: 2.3.10 → 2.3.11 (PATCH: one transfer rule reversed, totals and net worth
  corrected; no principle text changed, no schema change).
- CHANGED: a transfer may land on a CREDIT_CARD account (paying the card): that leg moves the credit
  pool, not cash, and joins the open billing period (`TRANSFER_TO_CREDIT_ACCOUNT` removed).
- CHANGED: income/expense totals (API summary + dashboard) exclude every internal flow — transfers,
  statement payments, prepayments, spec-028 settlements — since paying a card is not spending.
- FIXED: net worth counted a debt's original principal instead of what is still pending; the
  Cuentas screen now includes pending debts too, so both screens agree.
-->
<!--
Sync Impact Report — 2026-09-27 (amendment 2.3.10)
- Version change: 2.3.9 → 2.3.10 (PATCH: one write endpoint extended, one read endpoint added; no
  principle text changed, no schema change).
- CHANGED: `DELETE /accounts/:id` takes an optional body choosing what goes with the account
  (movements — incl. the other leg of its transfers and payments other accounts made into its
  periods —, instalment plans, recurring series, savings contributions); every other account those
  touched gets its money back in the same `$transaction`. New `GET /accounts/:id/deletion-impact`
  declares it first, from the same computation the delete runs.
  - **Principle VII**: form (a) — the account row is deleted FIRST inside the transaction; a
    concurrent retry blocks on its lock, deletes nothing and rolls back (`ACCOUNT_NOT_FOUND`), so
    no balance is restored twice.
  - **Principle VI**: `bank-account` composes the leaves of `credit-statement`,
    `recurring-expense`, `savings-entry` and `debt` through new narrow port methods; no adapter
    queries another's table.
- FIXED: a debt whose last payment moved money on a deleted account can be undone again
  (`Debt.lastPayment*` is cleared on account deletion, so undo only moves the counter back).
-->
<!--
Sync Impact Report — 2026-09-27 (amendment 2.3.9)
- Version change: 2.3.8 → 2.3.9 (PATCH: a rounding rule made explicit under Principle I; no
  schema change, no contract change).
- CHANGED (Principle I): instalments are rounded to the currency's minor unit, the last one
  absorbing the remainder. `@finance/money` gains `currencyScale(currency)` (CLP 0 / USD 2 / CLF 4,
  ISO 4217 minor unit otherwise) and `equalPrincipalSchedule` an optional `currency` (omitted keeps
  MONEY_SCALE). Callers: `InstallmentPlan.planCreation`/`applyUpdate`, `Debt.nextInstallmentAmount`/
  `pendingAmount` (an even split now charges row by row and settles exactly the remaining rows),
  web `schedulePreview`, `debtSchedule`/`debtInstallmentAmounts`, `calcRemaining`. Found reconciling
  real statements: a 64.990 CLP debt in 3 left 0,6666 peso on an account forever.
- Not migrated: schedules already stored keep their old amounts (dev data; `db:seed`/reimport).
-->
<!--
Sync Impact Report — 2026-09-26 (amendment 2.3.8)
- Version change: 2.3.7 → 2.3.8 (PATCH: one movement rule relaxed, one optional template column;
  no principle text changed, no schema change).
- CHANGED: an INCOME may now carry a card — ONLY on a `CREDIT_CARD` account, through one of its
  CREDIT cards that has its own `CardLimit` in the movement's currency: it is a payment towards that
  limit (e.g. the USD limit of a CLP card) and contributes "0" to the account pool
  (`MovementPolicy.validate`/`contribution`). Anything else still answers `CARD_NOT_ALLOWED`. The
  contract's blanket "income cannot be linked to a card" refine was removed from
  `create/updateTransactionSchema` — the domain is the only side that knows the account type and the
  card's limits.
- CHANGED (specs/027 template): Movimientos gains an optional `Moneda` column (empty = the account's
  currency). Another currency is only accepted on a credit card account whose card (explicit, or the
  primary) has its own limit in it — charges and payments go against that limit, never the pool;
  otherwise `IMPORT_CURRENCY_MISMATCH`. `TemplateCard.otherLimits` carries those limits and their
  usage; the planner tracks usage per (card, currency). `TEMPLATE_VERSION` unchanged.
-->
<!--
Sync Impact Report — 2026-09-26 (amendment 2.3.7)
- Version change: 2.3.6 → 2.3.7 (PATCH: one nullable column, one body FK; no principle text changed).
- ADDED: `RecurringExpense.endDate` (nullable) — the LAST occurrence (inclusive) of a series that
  ended. The contract gains a derived `status` (ACTIVE / PAUSED / FINISHED, never stored) and
  `nextDueAt` becomes nullable (null once FINISHED). `RECURRING_END_BEFORE_START` (400).
- ADDED: `POST/PATCH /transactions` accept `recurringExpenseId` — links a movement into its
  series' occurrence history (the column existed since the recurring redesign but nothing wrote
  it). **Principle II**: ownership-verified through `RecurringExpenseRepositoryPort.findOne`
  before persisting (`RECURRING_NOT_FOUND`, 404); `transaction` imports the leaf
  `RecurringExpenseDataModule` (**Principle VI**, graph stays acyclic).
- CHANGED (specs/027 template): Recurrentes gains `Referencia` + `Último pago`; Movimientos gains
  `Recurrente` (the series' reference) — `TEMPLATE_VERSION` unchanged, older files still read.
-->
<!--
Sync Impact Report — 2026-09-26 (amendment 2.3.6)
- Version change: 2.3.5 → 2.3.6 (PATCH: a new write endpoint under an existing principle, one
  billing query narrowed, no principle text changed).
- ADDED (specs/027): the fik template — `POST /import/template/preview` (validates, writes
  nothing) and `POST /import/template` (applies movements, transfers, debts + payments, instalment
  plans + payments, recurring series, savings goals + contributions, all-or-nothing in ONE
  `$transaction` with a 60 s timeout).
  - **Principle VII (idempotent writes)**: form (c), `Idempotency-Key` + `BaseIdempotentCommandHandler`,
    operation `import.template`, the effect and the COMPLETED mark in the same transaction. The
    preview is a POST only for body size and writes nothing (no key).
  - **Principle II (isolation)**: every FK in the body resolves against the user's OWN accounts and
    cards (loaded once, `listByUser`); anything else is "not found", never "empty".
  - **Principle VI (one adapter per table)**: `import` still owns no table; each table is written
    through its domain's port. New `*WithTx`: `DebtRepositoryPort.createWithTx`,
    `RecurringExpenseRepositoryPort.createWithTx`, `SavingsGoalRepositoryPort.createWithTx`,
    `BankAccountRepositoryPort.adjustOpeningWithTx`,
    `CreditStatementRepositoryPort.findOrCreateOpenForAccountWithTx`; `createManyWithTx` takes an
    optional pre-minted `id` (still UUID v7 — Principle VIII).
  - **Principle III (i18n)**: the template (sheet names, headers, values) is generated in the
    BROWSER precisely so the API keeps returning codes only.
- CHANGED: `installment-payment.listUnbilledDueForPlans` also requires `paidAt: null` — an
  instalment paid outside the app (imported) is never billed. No effect on plans bought in-app.
- CHANGED: the API's JSON body limit is 5 MB (`infra/http/body-limit.ts`, was Express's 100 KB,
  which already refused a 2.000-row statement import).
- New dependency: **`exceljs`** (apps/web only, loaded on demand) to WRITE the template with
  dropdowns. No schema change.
-->
<!--
Sync Impact Report — 2026-09-26 (amendment 2.3.5)
- Version change: 2.3.4 → 2.3.5 (PATCH: an existing write endpoint rewritten and brought under
  Principle VII; no principle text changed).
- CHANGED: `POST /import/transactions` now imports into ONE account (`{ bankAccountId, rows[] }`)
  and applies rows like hand-made movements (balance, credit pool, open billing period,
  `MovementPolicy` over a running total), all-or-nothing in one `$transaction`.
  - **Principle VII (idempotent writes)**: it now MOVES MONEY, so it adopts form (c) —
    `Idempotency-Key` + `BaseIdempotentCommandHandler`, operation `import.transactions`, the effect
    and the COMPLETED mark in the same transaction. This closes the one money-adjacent write the
    specs/015 rollout had deliberately left out (it had no client and no delta then; it has both now).
  - **Principle II (isolation)**: the body's `bankAccountId` is ownership-verified before anything
    is persisted (a foreign account answers 404); `categoryId`s go through `assertSelectableCategory`.
  - **Principle VI (one adapter per table)**: the `import` folder still owns no table — rows go
    through `TransactionWriterRepositoryPort.createManyWithTx`, deltas through `BankAccountRepositoryPort`.
- New dependency: **`read-excel-file`** (apps/web only, loaded on demand) to read `.xlsx` in the
  browser; `.csv` is parsed in-house. No backend dependency, no schema change.
-->
<!--
Sync Impact Report — 2026-09-25 (amendment 2.3.4)
- Version change: 2.3.3 → 2.3.4 (PATCH: a new global reference table-domain, `category`, plus a
  FK column on three existing tables; no principle text changed beyond correcting Principle VIII's
  stale table count — a routine addition that satisfies every existing data gate).
- ADDED: table-domain **`category`** (global, seeded, read-only — same treatment as `currency`:
  `domain/`+`application/`+`infrastructure/`+`presentation/`, `GET /categories`) and its leaf
  `category.data.module.ts` exporting the narrow `CategoryLookupPort` (`findById`,
  `idForSystemCode`). `Transaction`, `InstallmentPlan` and `RecurringExpense` lose their free-text
  `category` column for a **`categoryId`** FK (`onDelete: SetNull`). The catalogue is the SAME for
  every user; user-defined categories are deferred (`docs/PENDING.md`).
  - **Principle VIII (identifiers)**: `category.id` is UUID v7 like every row; the business key is
    `code` (`@unique`, what the seed upserts by), never the PK. Every body `categoryId` is `rowId`.
  - **Principle II (isolation)**: the table is global (no `userId`), so there is no ownership to
    verify — but a body-supplied `categoryId` IS verified before persisting
    (`assertSelectableCategory`: must exist → `CATEGORY_NOT_FOUND`, must not be a system row nor of
    the other movement type → `CATEGORY_NOT_ALLOWED`), the same "never persist an unchecked FK"
    rule applied to a reference table.
  - **Principle VI (one adapter per table)**: the domains storing a `categoryId` and the handlers
    that assign a system category ("Ahorro", "Deudas", "Intereses", "Pago facturación", "Prepago
    tarjeta" — now `isSystem` rows resolved by code) compose `CategoryLookupPort`; none queries the
    `category` table itself.
  - **Principle VII (idempotent writes)**: no new write endpoint.
  - No localized text crosses the API: a category exposes only `code`; its name lives in the web's
    i18n (`categories.<CODE>`).
- CORRECTED drift: Principle VIII's body said "26 tablas"; the schema has **29** models now.
- New dependency: none. No migration beyond `db push` + `db:seed` (dev-only data).
-->
<!--
Sync Impact Report — 2026-09-25 (amendment 2.3.3)
- Version change: 2.3.2 → 2.3.3 (PATCH: a new column on the existing `session` table-domain plus
  three new endpoints under it, from a step-up-authentication feature; no principle text changed,
  no conformance debt closed — a routine addition that already satisfies every existing data gate,
  same shape as 2.3.1's own `session` addition and 2.3.2's `ip-geolocation-cache` one).
- ADDED: `Session.stepUpAt` (nullable) + the narrow port `SessionStepUpPort` (same adapter,
  second token — the precedent `CreditStatementLookupPort` already set) and three endpoints:
  `POST /auth/sessions/step-up` (TOTP code or password), `POST /auth/sessions/step-up/passkey-options`
  + `.../passkey-verify` (the passkey ceremony's two steps, reusing the existing challenge-cookie
  mechanism). Closing a session OTHER than the caller's own, or "cerrar todas las demás", now
  requires this session to have stepped up within 5 minutes (`STEP_UP_REQUIRED`, 403) — closing
  your OWN session (signing out) is exempt, unaffected.
  - **Principle VII (idempotent writes)**: form (a) applies without an `Idempotency-Key` header —
    `markSteppedUp` overwrites `stepUpAt` with a fresh `now()`, and repeating that write with the
    same or a later timestamp is harmless (no counter delta, no double side effect), the identical
    argument that already exempted `DELETE /auth/sessions/:id`/`revoke-others` in the 2.3.1 entry.
  - **Principle VIII (identifiers)**: no new identifier — `stepUpAt` isn't one, and every session id
    involved is validated exactly as before.
  - **Principle II (isolation)**: no new FK from a request body — a step-up is stamped on the
    caller's OWN `sid` (from its verified JWT), never a body-supplied session id; the passkey
    ceremony resolves and checks credential ownership the same way the existing passkey-login path
    already does.
  - New shared helper `user/application/totp.ts` extracted from the pre-existing MFA-login TOTP
    validation (same lockout threshold/window) so this feature reuses it instead of duplicating it
    — a refactor, not a new mechanism.
- New dependency: **none** — reuses `otpauth`, `@simplewebauthn/server` and `bcryptjs`, already
  dependencies of this domain.
- No migration beyond `db push` (dev-only data). No contract-breaking change to any existing
  endpoint.
- Templates requiring updates: none.
-->

<!--
Sync Impact Report — 2026-09-19 (amendment 2.3.2)
- Version change: 2.3.1 → 2.3.2 (PATCH: a new table-domain and one new dependency-free network
  call from specs/026-ipinfo-geolocation; no principle text changed, no conformance debt closed —
  a routine addition that already satisfies every existing data gate, same shape as 2.3.1's own
  `session` addition).
- ADDED: table-domain `ip-geolocation-cache` (26th table-domain; see CLAUDE.md's `apps/api`
  architecture section for the mechanism) — its `id` is a UUID v7 per Principle VIII, its real
  business key (`ip`) lives in its own `@@unique` column, never the PK. No HTTP endpoint was added
  (Principle VII form (a)/(b)/(c) N/A — nothing here is a client-triggered write); the one write
  this domain performs (`upsert` keyed on `ip`) is protected by that same unique constraint acting
  as the concurrency guard, the same argument Principle VII form (b) already recognizes for a
  natural key. No FK from a request body (Principle II N/A) — the table has no `userId` at all
  (global cache, by design: the same IP looked up by different users shares one row).
- New dependency: **none** — the call to IPinfo Lite uses Node 20's native `fetch`/
  `AbortSignal.timeout`, confirmed by dependency audit to be this backend's first outbound HTTP
  call to a third-party service that isn't S3 (which uses its own SDK). New optional env var
  `IPINFO_TOKEN` — same "inert without config" precedent as `GEOIP_DB_PATH`/S3, never read via
  `getOrThrow`, never a boot failure.
- No migration: dev-only data, `db push` adds the table. No contract-breaking change to any
  existing endpoint — `GeoIpLookup.lookup(ip): Promise<GeoLocation>` keeps its exact signature,
  `SessionIssuer` is unmodified.
- Driven by an SDD cycle (specs/026), closing `docs/PENDING.md` point 4b (a documented "for later"
  item, not a conformance-debt entry this constitution itself tracked).
- CORRECTED existing drift while here: Principle VIII's own body text still said "24 tablas" even
  after the 2.3.1 amendment added the 25th (`session`) — that amendment only updated the Sync
  Impact Report, not the principle's prose. Now reads **26 tablas**, current as of this domain.
- Templates requiring updates: none.
-->

<!--
Sync Impact Report — 2026-09-19 (amendment 2.3.1)
- Version change: 2.3.0 → 2.3.1 (PATCH: a new table-domain and two new dependencies from
  specs/023-real-sessions; no principle text changed, no conformance debt closed — a routine
  addition that already satisfies every existing data gate).
- ADDED: table-domain `session` (25th table-domain; see CLAUDE.md's `apps/api` architecture section
  for the mechanism) — its `id` is a UUID v7 per Principle VIII, its `DELETE`/`revoke-others`
  endpoints satisfy Principle VII form (a) (a terminal delete is naturally idempotent — no
  `Idempotency-Key` required, since neither endpoint moves money/credit/instalment state), and its
  one path param (`DELETE /auth/sessions/:id`) is ownership-checked before deletion per Principle II
  (404 `SESSION_NOT_FOUND`, never 403). No new principle or amended rule was needed — this is
  confirmation the existing gates already covered this shape of change, not an extension of them.
- New dependencies (`apps/api` only): `ua-parser-js` (User-Agent → device label, parsed once at
  session creation), `maxmind` (local `.mmdb` GeoLite2 reader, no network call). New optional env var
  `GEOIP_DB_PATH` — deliberately NOT read via `getOrThrow` like the required secrets; absent, the
  country-resolution feature is inert (same "inert without config" precedent S3/attachments already
  established), never a boot failure.
- No migration: dev-only data, `db push` adds the table. No contract-breaking change to any existing
  endpoint — `POST /auth/refresh`/`POST /auth/logout` keep their exact request/response shape, only
  their internal session bookkeeping changed.
- Driven by an SDD cycle (specs/023), not a conformance-debt closure — a new feature request
  ("Sesiones y dispositivos reales") replacing a frontend-only placeholder.
- Templates requiring updates: none.
-->

<!--
Sync Impact Report — 2026-09-04 (amendment 2.3.0)
- Version change: 2.2.0 → 2.3.0 (MINOR: two documented conformance-debt items closed with a
  reference implementation; no principle text redefined — both normative rules this closes were
  already worded correctly by the 2.0.0 amendment, so this entry is a closure record, not a
  wording change).
- RECORDED: the keyset-pagination cursor MAC requirement (Architecture norm "Unbounded list growth
  (paginated reads)") and the object-storage-key opacity requirement (Architecture norm "Uploaded
  files are validated, not trusted") now both have a reference implementation —
  specs/017-opaque-identifiers. `transaction/application/queries/transaction-cursor.ts`'s
  `encodeCursor`/`decodeCursor` produce and verify `base64url("<version>|<occurredAt>|<id>") + "." +
  base64url(HMAC-SHA256(secret, payload))`, verified with `crypto.timingSafeEqual`; any MAC mismatch,
  unrecognized version, or malformed two-part shape throws the existing `InvalidCursorError`
  (`INVALID_CURSOR`). New env var `CURSOR_SIGNING_SECRET`, read via
  `infra/config/cursor.config.ts`'s `getCursorSigningSecret` (`ConfigService.getOrThrow`, same
  fail-fast-at-boot pattern as the JWT secrets). Separately, `transaction-attachment/domain/
attachment-policy.ts`'s `storageKeyFor()` dropped its `userId`/`transactionId`/`attachmentId`/
  filename parameters entirely and now returns a flat `randomUUID()` (v4, deliberately NOT
  `generateRowId()`'s UUID v7 — v7's embedded 48-bit timestamp would leak an approximate upload time,
  which the opacity requirement forbids just as much as a userId would). `docs/PENDING.md` § "Deuda
  de conformidad..." points 5 and 6 are marked closed; point 7 (API versioning gap) remains, unchanged
  by this amendment.
- No migration: existing `TransactionAttachment` rows keep their old-format `storageKey` (still
  resolves against whatever a local bucket has under it); only newly uploaded attachments get the
  opaque format. In-flight cursors are simply invalidated on deploy (a cursor's whole lifetime is one
  scroll) — accepted per the original 2.0.0 report.
- `specs/010-movement-transfers-attachments/data-model.md:34-35`, which ratified the old derived
  `storageKey` format, is annotated with the contradiction per the 2.0.0 report's own instruction to
  do so when this was next touched.
- Driven by an SDD cycle (specs/017), following directly from the 2.0.0 audit's own catalogued
  conformance debt (docs/PENDING.md points 5-6).
- Templates requiring updates: none — no new data gate needed (the existing identifier-format and
  idempotency gates already covered the shape of this change).
-->

<!--
Sync Impact Report — 2026-09-04 (amendment 2.2.0)
- Version change: 2.1.0 → 2.2.0 (MINOR: Principle VIII gets its reference implementation — the
  format it names goes from "TBD, declare it" to a concrete, enforced value — and Principle II's
  body-supplied-FK-ownership clause closes its last five open violations; no principle redefined
  in a backward-incompatible way, no prior rule weakened).
- AMENDED Principle VIII text: "23 tablas" → **24 tablas** (matching §VI's own count since the
  2.1.0 amendment), and the format is no longer merely "declared in the constitution" as a
  placeholder — it is now named explicitly: **UUID v7**. The validation clause is also widened from
  "todo parámetro de ruta" to "todo parámetro de ruta o campo del cuerpo", and now says explicitly
  that a well-formed UUID of the wrong version is rejected too, not only an arbitrary malformed
  string — closing an ambiguity the original 2.0.0 wording left open.
- RECORDED: Principle VIII (Identificadores, added in 2.0.0 as two targets with zero conformance —
  one format across the schema, and validation at the edge) now has a reference implementation —
  specs/016-unified-row-ids. Every table's `id` default changed from `@default(cuid())` to
  `@default(uuid(7))` (Prisma 7 generates it client-side, no native Postgres v7 function needed);
  the five write paths that previously minted their own id with `randomUUID()` (uuid v4) — paying a
  credit statement, paying an installment, creating an installment plan, creating a transfer,
  uploading an attachment — now go through one shared helper,
  `apps/api/src/infra/id/generate-row-id.ts`, producing the identical format. A new shared zod
  schema, `rowId` (`packages/contracts/src/common/row-id.ts`, `z.uuidv7()`), replaces the bare
  `z.string()`/`z.string().min(1)` on the 13 path-param schemas and the ~62 id-shaped contract
  fields; `ZodValidationPipe`/`ZodParamsPipe` map any failure on that schema to one shared
  `INVALID_ID_FORMAT` code (with `field`), via a small schema-walking helper
  (`zod-issue-meta.ts`) rather than hard-coding per-field detection. `docs/PENDING.md` § "Deuda de
  conformidad..." points 1 and 2 are marked closed.
- RECORDED (same amendment, scope extended 2026-09-04 by product-owner decision): specs/016 also
  closes Principle II's body-supplied-FK-ownership clause for the five write paths the 2.0.0 audit
  named as unverified — `POST /import/transactions` (`bankAccountId`), `POST|PATCH /investments`
  and `/recurring` (`bankAccountId`), `POST|PATCH /installments` (`paymentAccountId` and `cardId`).
  A new narrow port, `BankAccountLookupPort.accountOwned(userId, accountId)`
  (`bank-account/domain/ports/bank-account-lookup.port.ts`, mirroring the existing
  `CountryLookupPort`/`FinancialInstitutionLookupPort` convention), backs the first four; the fifth
  (`cardId`) needed no new port — `CardAccountRepositoryPort.kindForCard` already scoped by
  `userId`, so the fix was closing the conflation where a `null` result (foreign card,
  indistinguishable from "no card sent") was silently treated as the latter and the foreign id
  persisted anyway. `docs/PENDING.md` point 3 is marked closed (all six original entries: one
  closed by specs/015's `savingsGoalId`, five by this). `POST /transactions`'s `cardId` and
  `POST /wallet` were verified, not modified — the audit cited both as the pattern already
  correctly applied, not as violations.
- Points 5 (cursor MAC), 6 (storage-key derivation) and 7 (API versioning gap) are UNCHANGED by
  this amendment — this report is not rewritten to match (Sync Impact Reports are append-only
  history).
- Explicitly NOT addressed by specs/016 (recorded so it isn't assumed done): route-declaration
  ordering (`GET /transactions/summary`/`transfers/:groupId` before `:id`) is still required —
  format validation runs only once NestJS has already picked a route by declaration order, so it is
  a second, independent layer of defense, not a fix for that fragility. Business identifiers
  (institution `code`, CBU, `RUT-`/`PSP-`/`AGF-` catalogue keys) are unaffected by design — they
  were never the row identifier this principle governs.
- Driven by an SDD cycle (specs/016), following directly from the 2.0.0 audit's own catalogued
  conformance debt (docs/PENDING.md points 1-2, then 3, folded into the same feature's scope by
  explicit product-owner decision rather than a fresh audit).
- Templates requiring updates: none — the three data gates the 2.0.0 amendment added to
  `plan-template.md`'s Constitution Check already covered this; specs/016's own plan satisfied them
  without needing new gate language.
-->

<!--
Sync Impact Report — 2026-09-03 (amendment 2.1.0)
- Version change: 2.0.0 → 2.1.0 (MINOR: one new enforceable fact recorded, one preexisting drift
  corrected, no principle redefined in a backward-incompatible way).
- AMENDED Principle VI title and body: "23 domains" → **24 domains** — `idempotency-record`
  (specs/015) is a new table-domain, `domain`+`application`+`infrastructure` only, deliberately no
  `presentation` (the mechanism is invisible over HTTP by design, Principle VII's own reference
  implementation). Also CORRECTED a preexisting inconsistency the drafting missed at the time:
  the section header said "23 domains" while a sentence three paragraphs down claimed "all 21
  table-domains use the four layers" — neither number was ever accurate (several table-domains
  whose rows exist only inside another aggregate, e.g. `card-account`/`card-limit`/
  `billing-settings`/`installment-payment`, deliberately use only `domain/` + `infrastructure/`).
  Replaced the hard-coded count with a qualitative description (every table-domain uses at least
  `domain/` + `infrastructure/`; `application/` and `presentation/` are added only where the domain
  has its own commands/queries or HTTP surface) so this stops silently drifting every time a domain
  is added.
- RECORDED: Principle VII (Idempotencia de escrituras, added in 2.0.0 as a target with zero
  conformance) now has a reference implementation — specs/015-idempotent-money-writes, form (c):
  client-supplied `Idempotency-Key` + `IdempotencyRecord`'s `@@unique([userId, key])`, a two-phase
  RESERVE/EXECUTE protocol where the effect and the `COMPLETED` mark commit in one transaction. Ten
  money-moving endpoints are protected; `docs/PENDING.md` § "Deuda de conformidad..." point 4 is
  updated to reflect this closure, and its point 3 drops one of six unverified body FKs
  (`savingsGoalId`, also closed by specs/015). The other conformance-debt points from the 2.0.0
  report (identifier format unification, path-param validation, five remaining FKs, cursor MAC,
  storage-key derivation) are UNCHANGED by this amendment — see `docs/PENDING.md` for current state,
  this report is not rewritten to match (Sync Impact Reports are append-only history).
- Not driven by a fresh audit — driven by specs/015's own T077, executed by its own procedure rather
  than as a side effect of a feature task (flagged HIGH by `/speckit-analyze` on 2026-09-02 and
  resolved by ordering tasks.md this way).
- Templates requiring updates: none — this amendment touches only §VI's own prose, no new gate.
-->

<!--
Sync Impact Report — 2026-09-02 (amendment 2.0.0)
- Version change: 1.49.0 → 2.0.0 (MAJOR). Two additions would have been MINOR on their own, but
  TWO EXISTING RULES ARE REDEFINED IN A BACKWARD-INCOMPATIBLE WAY, which this document's own
  versioning policy classifies as MAJOR: (1) the keyset-pagination cursor's "opaque" was a
  descriptive word and is now a verifiable requirement (MAC + version id) that the shipped cursor
  does not meet; (2) object-storage keys may no longer derive from a user or resource identifier,
  which invalidates the `storageKey` format ratified with specs/010. Additionally, new Principle VIII
  forbids a state the schema is currently IN (two id formats in the same column). Callers, stored
  keys and in-flight cursors are all affected.
- AMENDED Principle II (Per-User Data Isolation): the legacy Next.js mechanism (`session.user.id`,
  `auth()` inside `app/api/**/route.ts`) is replaced by the NestJS/CQRS reality — `JwtAuthGuard` +
  `@CurrentUser`, the `userId` carried on every command/query, and the scoping applied to the Prisma
  query itself rather than checked after an unscoped read; the cron's `scope: "system"` command is
  named as the sole exception. Closes part of the drift acknowledged in the 1.11.0 report and in the
  "Migration status" bullet. NEW normative paragraph: a body-supplied FK MUST be ownership-verified
  BEFORE being persisted, and a null-returning ownership resolver MUST NOT be conflated with an
  absent field.
- ADDED Principle VII (Idempotencia de escrituras): every HTTP write must be retry-safe by one of
  three declared mechanisms (terminal state machine / natural key + unique constraint / client-supplied
  request identity), with `+= 1` counters, keyless `createMany` and unguarded timestamp re-stamping
  named as non-satisfying; balance-, credit-pool- and instalment-count-moving writes require (b) or (c).
- ADDED Principle VIII (Identificadores): one row-identifier format across all 23 tables, no two
  formats in one column, structurally validatable and validated at the edge before reaching a
  command/query; identifiers are never reused; business identifiers are their own columns with their
  own validation and are never the PK; an identifier is not authorization.
- AMENDED Architecture norm "Unbounded list growth (paginated reads)": "opaque" replaced by a MAC +
  version-id requirement, with `INVALID_CURSOR` now triggered by MAC failure.
- AMENDED Architecture norm "Uploaded files are validated, not trusted": object-storage keys MUST be
  opaque and MUST NOT derive from any user or resource identifier, because a key inside a presigned
  URL is public surface (address bar, `Referer`, intermediate caches).
- ADDED Governance bullet: API versioning / deprecation / contract-breaking-change policy is recorded
  as a KNOWN GAP, explicitly out of scope of this amendment (zero external consumers today).
- Driven by a read-only identifier audit of code + SDD artifacts (2026-09-02), not by an SDD feature
  cycle. Language: the amendment text is recorded verbatim in the maintainer's Spanish, matching the
  project's existing bilingual governance practice in `CLAUDE.md`.
- Templates requiring updates: ✅ `.specify/templates/plan-template.md` (Constitution Check gained
  three explicit data gates — identifier format, idempotency mechanism, body-FK ownership).
  `.specify/templates/spec-template.md` — no change needed (it deliberately asks for key entities
  "without implementation"; identifier format is a plan-level concern). `.specify/templates/
  tasks-template.md` — no change needed (its categories already carry contract/data-model tasks).
- ⚠ CONFORMANCE DEBT — the code does NOT satisfy this amendment on the day it is ratified. Known
  violations, from the 2026-09-02 audit, none of them fixed by this document:
  * Principle VIII, one format: 23/23 PKs are `@default(cuid())` but runtime-minted ids use
    `randomUUID()` in the same `id` columns (`pay-credit-statement.handler.ts:126`,
    `pay-installment.handler.ts:126`, `create-transfer.handler.ts:65`,
    `upload-attachment.handler.ts:61`).
  * Principle VIII, validation at the edge: all 13 path-param schemas are `z.string().min(1)`;
    there is no format validation anywhere (`packages/contracts/src`: 0 hits for `.cuid(`/`.uuid(`).
    This also means specs/009's SC-007 is only trivially met.
  * Principle II, body FKs: six write paths accept and persist an unverified foreign FK —
    `POST /import/transactions` (`bankAccountId`), `POST /savings/entries` (`savingsGoalId`),
    `POST|PATCH /investments` and `/recurring` (`bankAccountId`), `POST|PATCH /installments`
    (`paymentAccountId`), plus `POST /installments`'s `cardId`, whose `kindForCard` returns `null`
    for a foreign card — exactly the conflation the new paragraph forbids.
  * Principle VII: `POST /transactions`, `/transactions/transfers`, `/import/transactions`,
    attachment upload and `POST /installments` are unprotected against retry; `POST /debts/:id/
    register-payment` and `/undo-payment` are raw `+= 1`/`-= 1` counters; `POST /debts/:id/settle`
    re-stamps `settledAt` unguarded.
  * Cursor MAC: `transaction/application/queries/transaction-cursor.ts` is unsigned base64url.
  * Storage keys: `attachment-policy.ts:48-63` derives the key from `userId`/`transactionId`/
    `attachmentId` and it egresses verbatim inside the presigned URL.
  These are now constitutional violations rather than undocumented gaps, and each needs its own
  spec/plan to close. ✅ Catalogued in `docs/PENDING.md` § "Deuda de conformidad con la constitución
  v2.0.0" (7 entries: the 6 violations above + the API-versioning gap), per the "No silent
  placeholders" gate — that section is the project-wide index; this report is the `file:line` detail.
  Note recorded there: entry 6 (storage keys) CONTRADICTS
  `specs/010-movement-transfers-attachments/data-model.md:34-35`, which ratified the derived
  `storageKey` format — that spec needs the contradiction annotated when it is next touched.
-->

<!--
Sync Impact Report — 2026-08-29 (amendment 1.49.0)
- Version change: 1.48.0 → 1.49.0 (MINOR: new enforceable rule — the payment due date's cycle type
  is now configured independently of generation's — no principle removed or redefined).
- New **`BillingSettings.paymentDueCycleType`** (`BUSINESS_DAY` default | `CALENDAR_DAY`) decides how
  `paymentDueDay` is counted — resolving the "días hábiles only, no calendar-day alternative" limitation
  recorded in amendment 1.48.0 below. **Independent of `cycleType`** (generation): an issuer can
  generate on a fixed day-of-month but still owe payment N días hábiles later, or vice versa, so the
  two must never be coupled to the same setting.
- `paymentDueDate(closedAt, paymentDueDay, paymentDueCycleType)` gained a CALENDAR_DAY branch (first
  occurrence of `paymentDueDay` as a day-of-month strictly after `closedAt`) via a new shared helper,
  `nextCalendarDayAfter`, which also now backs `nextBoundaryAfter`'s own CALENDAR_DAY branch so the two
  "day-of-month, strictly after anchor" computations can't drift apart.
- `AccountForm`/`BillingSettingsModal` gain a second, independent días-hábiles/día-del-mes Segmented
  for payment (next to generation's own); the `paymentDueDay` field's label/placeholder/hint switch on
  `paymentDueCycleType` the same way `billingCycleDay`'s already switch on `cycleType`.
- Driven by a direct (non-SDD) implementation request. Templates requiring updates: none.
-->

<!--
Sync Impact Report — 2026-08-24 (amendment 1.48.0)
- Version change: 1.47.0 → 1.48.0 (MINOR: new enforceable rule — how a billing cut-off/due date is
  counted — no principle removed or redefined).
- `BillingSettings` gains **`cycleType`** (`BUSINESS_DAY` default | `CALENDAR_DAY`): BUSINESS_DAY
  counts `billingCycleDay` as días hábiles (Mon-Fri, excluding Chilean public holidays — via the new
  `date-holidays` dependency, Chile only, matching the MVP's single market) since the PREVIOUS
  period's close, matching a real issuer's cadence (e.g. BCI: 20 días hábiles to generate). CALENDAR_DAY
  is the original fixed day-of-month behavior, kept for accounts already configured that way — both
  compute the same closing boundary (`billing-settings/domain/billing-cycle.ts`'s
  `nextBoundaryAfter`), only the counting rule differs.
- **`BillingSettings.paymentDueDay`** stops being a reserved/unused column: it is now business days
  (días hábiles only — no calendar-day alternative exists for this one yet) counted DIRECTLY from a
  period's own close — the same mechanism generation's `nextBoundaryAfter` already uses, just anchored
  to `closedAt` instead of `periodStart` (e.g. BCI: closes 22 Jul → 10 días hábiles → due 5 Aug, and
  that same close also starts the clock for the NEXT closing, 20 días hábiles later on 20 Aug, from
  which its own due date runs in turn) — `paymentDueDate(closedAt, paymentDueDay)` is a direct call to
  `addBusinessDays`, exposed as the new **`CreditStatement.dueDate`** (null while OPEN, or when
  unconfigured). This is INFORMATIONAL only — no automatic payment execution exists yet
  (`paymentMethod: AUTOMATIC` stays locked in the UI; see
  `docs/PENDING.md`).
- Known, documented limitation: `currentCycleStart` (the helper that still scopes a card's own
  independent `CardLimit` sub-limit to "since the current cycle began" — the account-level shared pool
  stopped needing this in the 2026-07-25 persisted-`creditUsed` amendment) has no fixed day-of-month to
  reconstruct a BUSINESS_DAY cycle's start from `now` alone, so it returns `null` for such accounts —
  that sub-limit reverts to all-time scoping on a BUSINESS_DAY account, same as when no cycle is
  configured at all.
- Driven by a direct (non-SDD) implementation request — días hábiles billing/payment-due support,
  Chile-only, using `date-holidays`.
- Templates requiring updates: none.
-->

<!--
Sync Impact Report — 2026-08-22 (amendment 1.47.0)
- Version change: 1.46.0 → 1.47.0 (MINOR: one principle sharpened with an explicit corollary; no
  principle removed, no prior rule weakened).
- Sharpens §I's carry-over rule ("An unpaid remainder is a figure, never a rewrite") with **"The
  carry chain lives at whichever level actually receives the payment — never at both"**: a credit-card
  instalment plan is never paid instalment-by-instalment (that would double-count the debt already
  reserved on the card's pool at purchase time), so its shortfall carries PERIOD-to-period
  (`CreditStatement.carriedOverAmount`), not instalment-to-instalment — and settling the period, in
  full or short, settles every instalment it billed. `InstallmentPayment.carriedOverAmount` stays "0"
  for such a plan; every other plan (paid instalment-by-instalment) keeps the carry there, unchanged.
  The last-item corollary still holds at whichever level receives the payment — a statement period
  always has a successor to carry into, so it is never the "last item" that corollary describes.
- Driven by specs/014-installment-credit-billing: a credit-card plan's purchase now consumes the pool
  in full on purchase day (a movement carrying `installmentPlanId`, excluded from any period's total)
  and its schedule bills one instalment per period via a new `InstallmentPayment.creditStatementId`
  column (nullable FK, `SetNull`) — necessary because periods are generated lazily, so deriving
  "billed" from date windows alone would miss or double-charge an instalment falling in a gap between
  two periods.
- Templates requiring updates: none.
-->

<!--
Sync Impact Report — 2026-08-22 (amendment 1.46.0)
- Version change: 1.45.0 → 1.46.0 (MINOR: two new enforceable rules; no principle removed).
- New rule **"An unpaid remainder is a figure, never a rewrite"**: when a payment fails to cover what
  was owed, the shortfall MUST be carried onto the next unpaid item as a column of its own
  (`CreditStatement.carriedOverAmount`, `InstallmentPayment.carriedOverAmount`), and the SCHEDULE —
  the amounts and dates originally agreed — MUST never be rewritten to absorb it. One mechanism for
  "what you didn't cover", not one per domain. Corollary: the last item in a sequence has no successor
  to carry into, so it is NOT settled by a short payment; it keeps its partial credit and stays
  payable, because a shortfall counted both on the item and on its carry is the same debt twice.
- New rule **"Declare an irreversible impact with the code that applies it"**: an operation that
  deletes real movements or moves real balances MUST state, before confirming, what it will undo — and
  that statement MUST be produced by the SAME function the operation runs (`planDeletionReversal`),
  never by a second implementation that can drift from it. A confirmation describing an effect that
  did not happen is worse than no confirmation.
- Reinforces "Money is never a float" (§I) and the one-aggregate-per-transaction exception already
  documented for `PayCreditStatementHandler`: paying an instalment writes three aggregates in one
  `prisma.$transaction` for the same reason — a marked instalment whose expense never landed leaves
  the books wrong with nothing to detect it.
- Templates requiring updates: none.
-->

<!--
Sync Impact Report — 2026-08-15 (amendment 1.45.0)
- Version change: 1.44.0 → 1.45.0 (MINOR: new enforceable scope rule; no principle removed).
- Delivery norms gain **"Scope is data, not code"**: the MVP (`docs/MVP.md`) is Chile-only with three
  currencies (CLP, USD and CLF — the ISO 4217 code for the UF), and investments last. Narrowing the
  product MUST be done by shrinking the SEEDED CATALOGUE, never by deleting the capability: the FK
  `Country`, the `?country=` filter, `accountNumberFormat`/`isValidCbu`/`usesAccountAlias` and
  `InstitutionKind.PAYMENT_PROVIDER` all stay, with their tests.
- Corollary made explicit: **a seed that stops CREATING a row has not removed it.** A seed that
  defines a catalogue MUST also retire what no longer belongs (`deleteMany` on the complement), or a
  previously seeded database silently keeps the wider scope.
- Research that leaves the seed MUST be written down before it is deleted — `docs/CATALOGO_REGIONAL.md`
  holds the Argentine catalogue (BCRA entity codes), the CBU/CVU/alias rules, the identifier types per
  country and the currency links, so re-expanding is copy-back rather than re-research.
- The UF is a unit of account, not a spendable currency, and this app has no FX source: a UF amount is
  stored and shown in UF and gets NO approximate CLP hint, because there is no honest number to write
  into the static rate table.
- Templates requiring updates: none.
-->

<!--
Sync Impact Report — 2026-08-15 (amendment 1.44.0)
- Version change: 1.43.0 → 1.44.0 (MINOR: new `InstitutionKind` value + a sector the catalogue was
  missing; no principle removed or redefined).
- `InstitutionKind` gains **FUND_MANAGER** — an administradora general de fondos / corredora
  administers third-party money invested in funds or instruments without taking deposits or issuing
  payment instruments, so its ONE product is the investment account.
- Catalogue gap this closes: not a single institution declared `INVESTMENT`, so the institution
  picker of an INVESTMENT account was empty except for "sin institución". Fintual was in the table
  only as `Fintual Prepago S.A.` (the prepaid licence), and the permissive
  `institution-account-type` filter does NOT rescue an institution that HAS rows — only one with
  none. **A product nobody offers is a catalogue hole, not a UI bug**: check the join table before
  concluding a filter is broken.
- Banks keep their own INVESTMENT product (ESTABLISHED + STATE): the user opens the fund account at
  the brand they know, not at that bank's AGF subsidiary — so a bank-owned AGF is NOT a separate row.
- Two legal entities sharing a brand stay two rows (Fintual Prepago vs Fintual AGF); the product
  filter is what keeps the picker from ever showing both.
- Keys: fund managers receive no transfers and hold no institution code, and their RUTs were not
  verified one by one, so the key is `AGF-<slug>` — the `PSP-<slug>` precedent: say the key is
  internal instead of inventing a regulator identifier.
- **A licence is a permission, not a product:** Fintual Prepago S.A. holds the prepaid licence and
  issues no card at all — it uses it to run a payment account that receives transfers. Its `kind` is
  therefore `PAYMENT_PROVIDER`, not `NON_BANK_ISSUER`, with the reason recorded in `notes`. The
  register says what an entity MAY do; only its actual product belongs in the catalogue.
- Not modelled on purpose: "this institution issues no cards". `ALLOWED_CARD_KINDS` is per account
  TYPE, and a per-institution capability flag would age worse than the catalogue itself — which
  guides the picker and never rejects a write.
- Templates requiring updates: none.
-->

<!--
Sync Impact Report — 2026-08-15 (amendment 1.43.0)
- Version change: 1.42.0 → 1.43.0 (MINOR: new enforceable rule; no principle removed or redefined).
- Banking-domain norms gain **"Cash is not optional"**: registration creates the user's cash account
  and the LAST one cannot be deleted (`CASH_ACCOUNT_REQUIRED`, via `countByType`). A second cash
  account is still deletable. The rule is decided once in the contract (`isDeletableAccount`) so the
  UI hides the action the API would refuse instead of offering it and failing.
- `RegisterHandler` now composes `BankAccountDataModule` — the first cross-domain write at
  registration, and the reason `user.module.ts` imports that leaf.
- Templates requiring updates: none.
-->

<!--
Sync Impact Report — 2026-08-15 (amendment 1.42.0)
- Version change: 1.41.0 → 1.42.0 (MINOR: three new enforceable rules from an external review of the
  domain; no principle removed or redefined).
- Banking-domain norms gain **"The app records charges, it never computes them"**
  (`Transaction.financeCharge` — an issuer charge on a credit account: EXPENSE, no card, feeds the
  pool; previously UNRECORDABLE, since a credit-account expense required a card), **"A limit has two
  ends"** (`BankAccount.balanceCeiling`, mirror of `overdraftLimit`, `BALANCE_CEILING_EXCEEDED`) and
  **"Net worth counts what is owed"** (subtract `creditUsed` + unsettled debts; never also add
  installment plans, which already exist as movements).
- An installment plan with interest now charges its finance portion to the card's pool, so the pool
  reflects the debt COMMITTED rather than the price tag.
- Catalogue: the credit-only issuers (TCEEM) do have CMF institution codes — verified one by one on
  each entity's registry page (689, 707, 708, 288, 2527); only FISO keeps a `RUT-` key. Re-keying an
  entity requires retiring the old key explicitly, or the upsert leaves an orphan row behind.
- Known gap, deliberately not invented: a real issuer runs ONE limit and converts a foreign purchase
  into the account's currency against it. With no FX rate the app keeps per-currency limits separate
  and says so in the UI rather than showing an "available" figure the bank would not agree with.
- Templates requiring updates: none.
-->

<!--
Sync Impact Report — 2026-08-15 (amendment 1.41.0)
- Version change: 1.40.0 → 1.41.0 (MINOR: new enforceable rule + the first non-Chilean market; no
  principle removed or redefined).
- Banking-domain norms gain **"A market's rules are data about that market"**: account-number formats
  live in `contracts/accounts/account-number.ts` keyed by ISO alpha-2 and are applied permissively
  (unknown market ⇒ accept), with `isValidCbu` covering Argentina's CBU and CVU alike.
- `InstitutionKind` gains **PAYMENT_PROVIDER** — one kind for the PSP/SEDPE/EEDE/EMPE role.
  `BankAccount` gains **`accountAlias`** for the markets that identify accounts by alias.
- The web stops hardcoding `country="CL"`: both account forms ask for the country, which drives the
  institution catalogue, the account-number label/validation and whether an alias field exists at
  all. The edit panel derives the country from the saved institution — the account never stores one,
  since its institution already has it.
- Data: 9 Argentine banks keyed by their BCRA entity code (the first 3 digits of every CBU they
  issue, which is what makes it the natural key) and 3 PSPs keyed `PSP-<slug>`, their CVU prefixes
  not being published in the sources used. Colombia, Peru and Paraguay remain empty.
- Templates requiring updates: none.
- Enforcement is two-sided: `BankAccount.assertAccountIdentifiers` (create + update handlers, which
  resolve the country through the institution) answers `INVALID_ACCOUNT_NUMBER`/`INVALID_ACCOUNT_ALIAS`,
  and both web forms block their own submit with the same contract function.
- Follow-up TODOs: seed CO/PE/PY; no FX conversion exists, so a multi-currency net worth is still
  a sum of separate currencies. Both catalogued in `docs/PENDING.md`.
-->

<!--
Sync Impact Report — 2026-08-15 (amendment 1.40.0)
- Version change: 1.39.0 → 1.40.0 (MINOR: new enforceable rule + a rename; BREAKING for stored data
  and for the public contract's enum, but no principle removed or redefined).
- Banking-domain norms gain **"Name the product, not the sales pitch"**: `AccountType.CREDIT_LINE` is
  renamed **`CREDIT_CARD`** (it always meant the revolving-debt account), and the real "línea de
  crédito" of a current account — the OVERDRAFT — becomes `BankAccount.overdraftLimit`, a floor on the
  cash balance rather than an account type, since it has no card, statement or movements of its own.
- New errors: `OVERDRAFT_NOT_ALLOWED` (a line on a type that holds no spendable cash, or a negative
  one) and `OVERDRAFT_LIMIT_EXCEEDED` (the movement would pass the floor). The floor is enforced ONLY
  when a line is configured: an undeclared overdraft is not grounds to refuse a real movement.
- Note for readers: Sync Impact Reports above/below this one predate the rename and still say
  `CREDIT_LINE`; they are kept as written, being history.
- Migration: none written (dev data). Renaming an enum value cannot be pushed while rows still hold
  it — the local database was moved off the old value first, then reseeded.
- Templates requiring updates: none.
- Follow-up TODOs: multi-country (PSP kind, CBU/CVU + alias identifiers).
-->

<!--
Sync Impact Report — 2026-08-15 (amendment 1.39.0)
- Version change: 1.38.1 → 1.39.0 (MINOR: new `InstitutionKind` value + two whole sectors of
  reference data; no principle removed or redefined).
- `InstitutionKind` gains **COOPERATIVE** (a cooperative takes members' deposits and lends without
  being a bank). The catalogue, which covered only the prepaid register (TPEEM), now also seeds the
  credit-only issuers (TCEEM) and the cooperatives (BCCOO), all read off the CMF's own vigente lists.
- Reinforces "A catalogue is data": three entities hold BOTH licences (Tenpo, Inversiones LP,
  Tricard) and stay ONE row with two products — `kind` says what the entity is, the product table
  says what it sells.
- **Codes:** entities that receive no transfers have no institutional code (only Coopeuch, 672).
  Their key is their RUT prefixed `RUT-`, which states the fact instead of inventing a regulator
  code. Any future catalogue MUST do the same rather than guess.
- Data correction: 697 Inversiones LP S.A. is **La Polar**, not "Lider Bci" as an earlier external
  report claimed — verified against Tarjeta La Polar's own terms.
- Templates requiring updates: none.
- Follow-up TODOs: `OVERDRAFT_LINE` + renaming `CREDIT_LINE`; multi-country (PSP, CBU/CVU alias).
-->

<!--
Sync Impact Report — 2026-08-15 (amendment 1.38.1)
- Version change: 1.38.0 → 1.38.1 (PATCH: one nullable link + its UI; no principle added or changed).
- `InstallmentPlan.cardId` (nullable FK → `CardAccount`, `onDelete: SetNull` — deleting a card must
  never delete the debt it created) records which card a purchase in instalments was made with;
  optional, since a plan can equally be a bank loan. Enables "Cuotas activas" on `CardDetailPanel`,
  documented until now as not derivable.
- Templates requiring updates: none. Follow-up TODOs: unchanged (TCEEM registry, cooperatives).
-->

<!--
Sync Impact Report — 2026-08-15 (amendment 1.38.0)
- Version change: 1.37.0 → 1.38.0 (MINOR: new enforceable rule + new descriptive card/institution
  fields; no principle removed or redefined).
- Banking-domain norms gain **"The user recognises the brand, the regulator registers the entity"**:
  `FinancialInstitution.name` becomes the commercial name, new `legalName` holds the registered one,
  and the pickers search name + legalName + brands (`SearchableSelectOption.keywords`). New
  `retailFacing` hides corporate-only entities (foreign branches, BaaS providers such as Pomelo)
  from the pickers without removing them from the catalogue; `GET /institutions?retailFacing=true`.
- `CardAccount` gains four descriptive columns the model had no way to express: `isVirtual` (issuers
  hand out several virtual cards on one balance), `isAdditional` + `cardholderName` (a card issued to
  another person — knowing WHO spent is most of what this app adds over the bank's own statement) and
  `network` (new `CardNetwork` enum: VISA/MASTERCARD/AMEX/REDCOMPRA/OTHER). All optional, all
  descriptive: no rule depends on them yet.
- Data: legal names were verified against the CMF registries (TPEEM/TCEEM); brand↔entity links come
  from each product's own terms of service, which the registry does not carry — the softer half.
- Templates requiring updates: none.
- Follow-up TODOs: the TCEEM (non-bank CREDIT card issuers) registry and the cooperatives are still
  missing from the catalogue.
-->

<!--
Sync Impact Report — 2026-08-15 (amendment 1.37.0)
- Version change: 1.36.0 → 1.37.0 (MINOR: new enforceable rule; BREAKING for existing data, but no
  principle removed or redefined).
- Banking-domain norms gain **"A credit card is its own account, not an add-on"**: `ALLOWED_CARD_KINDS`
  becomes CHECKING/SIGHT/SAVINGS → DEBIT, CREDIT_LINE → CREDIT, PREPAID → PREPAID, INVESTMENT/CASH →
  none. A credit card on a deposit account is refused (`CARD_KIND_NOT_ALLOWED_FOR_ACCOUNT`), only a
  CREDIT_LINE account may carry a credit pool or billing settings (new
  **`CREDIT_SETTINGS_NOT_ALLOWED`**), and a type change that would strand already-issued cards is
  refused. SAVINGS gains a DEBIT card (ATM withdrawals: BancoEstado, Coopeuch).
- Consequences: `AddOnCardEligibility` → **`NoCreditLineEligibility`** (the add-on shape can no longer
  exist, so the fallback strategy states that instead of testing for it); the seed models the two
  bank-issued credit cards as their own `CREDIT_LINE` accounts, and its cash balances skip movements
  charged to a credit line (the same rule as 1.36.0, mirrored in the fixture).
- Known limitation this removes: there was no way to record "a payment to THIS add-on card" apart from
  ordinary account income, so income was never subtracted from an add-on pool. With the card on its own
  account, its statement payment is an ordinary expense on the paying account and the pool is exact.
- Migration: none written (dev data; `pnpm db:seed` regenerates). A production dataset would need each
  add-on CREDIT card moved to a new CREDIT_LINE account, carrying its pool, statements and movements.
- Templates requiring updates: none.
- Follow-up TODOs: `OVERDRAFT_LINE` (the real "línea de crédito" of a checking account) is still
  unmodelled, and `CREDIT_LINE` keeps a name that describes it poorly — both deferred.
-->

<!--
Sync Impact Report — 2026-08-15 (amendment 1.36.0)
- Version change: 1.35.0 → 1.36.0 (MINOR: new enforceable rule correcting how a credit purchase
  moves cash; no principle removed or redefined).
- Banking-domain norms gain **"Cash moves once, when it actually moves"**: a movement charged to a
  credit line MUST NOT move `currentBalance`; the cash leaves when the statement is paid, and that
  payment movement is what moves the paying account's balance. One rule per side
  (`cashDelta` in the API, `drawsOnCredit`/`balanceAfter` on the web), obeyed by every write path.
- Fixes three defects that shared one cause (nobody owned "when does cash move"): a purchase with a
  CREDIT card debited the account at purchase time; paying a statement created its EXPENSE movement
  WITHOUT debiting the source account (breaking `currentBalance = initialBalance + Σincome − Σexpense`);
  and correcting a payment moved the balance from a base that had never been debited. Statement `sync`
  now also moves the source balance when it corrects the payment movement.
- Existing balances computed under the old behavior are NOT migrated (dev data; `pnpm db:seed`
  regenerates it). A production dataset would need a one-off recompute from the movements.
- Templates requiring updates: none.
- Follow-up TODOs: whether `CHECKING`/`SIGHT` should still allow a CREDIT card at all (a credit card
  is its own account, not a channel onto a checking balance) is open and breaking — see CLAUDE.md.
-->

<!--
Sync Impact Report — 2026-08-14 (amendment 1.35.0)
- Version change: 1.34.0 → 1.35.0 (MINOR: new enforceable rule, no spec of its own — implemented
  directly on branch 011; no principle removed or redefined).
- Banking-domain norms gain **"A catalogue is data, never an inference from classification"**: which
  account products an institution offers is stored (`institution-account-type`: `institutionId` +
  `type` + `isPrimary`, unique pair, `onDelete: Cascade` — mirrors `CountryCurrency`/
  `CountryIdentifierType`), NOT derived from `kind`/`category`. It MUST be applied permissively: an
  institution with no catalogued products passes every filter, the filter narrows the picker instead
  of rejecting a write, and an institution already saved on an account stays selectable.
- `FinancialInstitution.rut` was DROPPED (15 seeded values, no consumer anywhere): `code`
  (`@@unique([countryId, code])`) is the institution's identifier. `category` stays — unused at
  runtime, kept for grouping the picker as the catalogue expands beyond Chile.
- `accountType` (zod enum) moved from `contracts/accounts` to `contracts/common/account-type.ts` and
  is re-exported from `accounts`: `reference` needs it for `Institution.accountTypes` and `accounts`
  already imports `reference` (`InstitutionKind`), so a shared module is what breaks the cycle. Same
  reasoning that moved `identifierTypeSchema` to `reference` in 1.8.0. No call site changed.
- Business domains: 22 → 23 (`institution-account-type`).
- Templates requiring updates: none.
- Follow-up TODOs: `institutionKindForAccountType` (the BANK-only heuristic) is now redundant with
  the catalogue for the two account forms; kept only until the seeded catalogue covers every country.
-->

<!--
Sync Impact Report — 2026-08-14 (amendment 1.34.0)
- Version change: 1.33.0 → 1.34.0 (MINOR: new enforceable rule from specs/011 — prepaid as its own
  account product; no principle removed or redefined).
- Banking-domain norms gain **"A payment instrument holds no money of its own"**: money lives in an
  ACCOUNT, never in a card. A card is a channel onto its account's funds or credit line, so a card
  row MUST NOT carry a balance column of its own (`CardAccount.prepaidBalance`/
  `prepaidInitialBalance` were removed in specs/011). Consequently a prepaid product is modelled as
  an account type (`AccountType.PREPAID`), funded by an ordinary transfer or income — never by a
  dedicated "top up this card" endpoint — and several prepaid cards on one account share that
  account's single balance.
- Banking-domain norms also gain **"A prepaid account never goes negative"**: every outflow (an
  expense with a card, without one, or a transfer's outgoing leg) MUST be rejected
  (`PREPAID_INSUFFICIENT_BALANCE`) when it exceeds the balance — the rule belongs to the account
  type and is enforced in the pure policies (`MovementPolicy`/`TransferPolicy`), not per channel.
  An edit is validated against the balance BEFORE its own previous charge.
- Banking-domain norms also gain **"Which card kinds an account carries is one matrix"**: the
  account-type ↔ card-kind compatibility lives in ONE table in `@finance/contracts`
  (`ALLOWED_CARD_KINDS`), which `isCardableAccountType` derives from, and both the API and the UI
  read — never as scattered `if`s. Two distinct refusals: `ACCOUNT_CANNOT_HAVE_CARD` (this type
  carries no cards at all) vs `CARD_KIND_NOT_ALLOWED_FOR_ACCOUNT` (it carries cards, not this kind).
- Banking-domain norms also gain **"A financial product is not a setting"**: an account's `type`
  MUST NOT be convertible to or from `PREPAID` (`ACCOUNT_TYPE_CHANGE_NOT_ALLOWED`) — converting
  would drag cards that can't exist on the other side, a credit pool and billing periods with it.
- Templates requiring updates: none (no template references these norms).
- Follow-up TODOs: none.
-->

<!--
Sync Impact Report — 2026-08-11 (amendment 1.29.0)
- Version change: 1.28.0 → 1.29.0 (MINOR: new enforceable rules from specs/010 — transfers between
  own accounts, and file attachments on a movement; no principle removed or redefined).
- Banking-domain norms gain **"A transfer is not income nor expense"**: money moved between two of
  the user's OWN accounts MUST NOT count in any income/expense aggregate. When such a movement is
  represented as ordinary rows (here: two `Transaction` rows — an EXPENSE + an INCOME — sharing
  `transferGroupId`), no existing sum excludes it by itself, so the exclusion MUST live in ONE named
  predicate (`EXCLUDE_TRANSFERS` in the API, `excludeTransfers` on the web) applied by EVERY such
  aggregate, and any new aggregate MUST apply it. The LIST and the movement COUNT deliberately do
  not: both legs are real rows the user must see in their own account.
- Banking-domain norms also gain **"A paired write is one transaction"**: a record that only makes
  sense as a pair (the two legs of a transfer) MUST be created, edited and deleted as a unit inside a
  single `prisma.$transaction` that also carries both balance deltas, and MUST NOT be editable one
  leg at a time (`409 TRANSFER_EDIT_AS_PAIR`). A half-written transfer is money that vanished.
- Architecture norms gain **"Uploaded files are validated, not trusted"**: a file accepted from a
  client MUST be validated by the API itself — declared content type against an allow-list, real
  **magic bytes** against that declared type, and a size cap enforced by the upload interceptor with
  in-memory (never on-disk) storage. The `Content-Type` is chosen by the client, so trusting it would
  let an executable renamed to `.pdf` be stored and served back under that type.
- Architecture norms also gain **"External storage is a port, and its absence is inert"**: bytes
  living outside the database are reached through a domain port (`ObjectStoragePort`) whose adapter
  lives in `infrastructure/`, so the unit tier never touches the network. Missing credentials MUST
  leave the feature INERT — `isConfigured() === false` and `503 ATTACHMENTS_UNAVAILABLE` on
  write/read — never crash boot and never degrade the rest of the app. Deleting the remote object
  happens AFTER the database transaction; a failed remote delete is logged, not rolled back.
- New dependency: `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (`@types/multer` dev).
- New environment variables (all optional): `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`,
  `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE`.
- Schema: `Transaction.transferGroupId` (+ index); new table `transaction-attachment` → **domain 22**
  (Principle VI's count moves 21 → 22).
- i18n parity is now enforced by a TEST (`apps/web/src/i18n/parity.test.ts`), not by discipline.
- Propagated in the same session: `CLAUDE.md`, `docs/{english,spanish}/ARCHITECTURE.md`,
  `docs/PENDING.md`.
-->

<!--
Sync Impact Report — 2026-08-07 (amendment 1.28.0)
- Version change: 1.27.0 → 1.28.0 (MINOR: new enforceable rule under the banking-domain norms; the
  manual balance-reconciliation endpoint is withdrawn).
- Banking-domain norms gain **"A derived total maintains itself"**: a persisted total that is defined
  as a sum of rows (`BankAccount.currentBalance` = initialBalance + Σincome − Σexpense) MUST be
  updated by every write that changes those rows, inside the SAME database transaction as the row
  itself. It MUST NOT depend on a user-triggered "recalculate" action: a total that only refreshes
  when someone presses a button is wrong for as long as nobody presses it, and every view that reads
  it is quietly wrong too. The signed delta belongs in ONE named place
  (`transaction/domain/balance-delta.ts`), never re-spelled per call site.
- Withdrawn: `POST /accounts/:id/reconcile` and `BankAccount.reconcileBalance` — with the balance
  maintained on every movement there is nothing left to reconcile, and keeping a manual override
  invites the two paths to disagree.
- First application: `BankAccountRepositoryPort.incrementBalanceWithTx`, the `balanceDeltas`
  argument threaded through `saveNew`/`saveUpdate`/`removeWithCreditAdjustment`, and an e2e that
  creates, edits and deletes a movement asserting the balance after each step.
- Propagated in the same session: CLAUDE.md (`bank-account` domain description).

<!--
Sync Impact Report — 2026-08-07 (amendment 1.27.0)
- Version change: 1.26.0 → 1.27.0 (MINOR: new enforceable rule under the banking-domain norms; the
  previous "manual correction" allowance is withdrawn; no principle removed or redefined).
- Banking-domain norms gain **"Reconcile, never re-type"**: a stored financial figure that can drift
  from the movements behind it MUST be fixable by RECOMPUTING it from those movements, never by
  letting the user type a replacement. Reconciliation MUST be total — it recomputes from the period's
  DATE WINDOW (not from stale links), re-links the movements it found, and cascades to everything
  derived from the old figure (the payment movement and the account's `creditUsed`) inside ONE
  database transaction, so a period is never left half-reconciled.
- Withdrawn: the 2026-07-25 allowance for correcting a PAID statement's frozen amount by hand "with
  no cascade" — that rule let the app hold a number nothing supported. `correctAmount`,
  `canCorrectAmount`, the PATCH endpoint and `updateCreditStatementSchema` are removed.
- First application: `POST /accounts/:id/credit-statements/:statementId/sync`
  (`SyncStatementHandler`), `CreditStatement.syncAmount`, `netForPeriod`,
  `relinkToStatementWithTx`, `updateAmountWithTx`, and the per-row "Sincronizar pagos" button.
- Propagated in the same session: CLAUDE.md (`credit-statement` amendment).

<!--
Sync Impact Report — 2026-08-13 (amendment 1.33.0)
- Version change: 1.32.0 → 1.33.0 (MINOR: a new banking-domain rule — the prepaid instrument).
- **"A PREPAID card holds its own money"**: a prepaid card is neither a credit line nor a view onto
  the account's cash. It MUST carry its own persisted pot (`CardAccount.prepaidInitialBalance` seed +
  self-maintaining `prepaidBalance`), and an expense through it MUST be bounded by that balance
  (`PREPAID_INSUFFICIENT_BALANCE` — rejected, never allowed negative: a prepaid card declines, it does
  not lend) and MUST NOT touch the account's `currentBalance` nor any credit pool.
- **The money is counted exactly once.** It leaves the account when the card is LOADED — `POST
  /accounts/:id/cards/:cardId/load` writes a real EXPENSE movement on the account (category "Recarga
  prepago"), decrements the account's balance and credits the card, in ONE `prisma.$transaction`.
  Spending afterwards moves only the card's pot. The load movement MUST NOT carry the `cardId`:
  with it, it would be indistinguishable from spending through the card, which is precisely what must
  leave the account balance alone.
- Edits/deletes of a prepaid expense MUST revert the card's pot symmetrically, and — unlike the
  credit pool — regardless of any billing period being settled: a prepaid card has no statement.
- A prepaid balance sent for a CREDIT/DEBIT card is REJECTED (`PREPAID_BALANCE_NOT_ALLOWED`), never
  ignored. Unchanged: only CHECKING/SIGHT/CREDIT_LINE accounts may carry any card at all.
- Schema: `CardAccount.prepaidInitialBalance`, `CardAccount.prepaidBalance`. Contract: `Card` gains
  both; `createCardSchema` gains `prepaidInitialBalance`; new `loadPrepaidCardSchema`.
- First application: `MovementPolicy.assertWithinPrepaidBalance`/`prepaidDelta`,
  `accountBalanceDelta`, `LoadPrepaidCardHandler`, and the web `LoadPrepaidPanel` +
  `AccountVisualCard`/`CardDetailPanel`/`CardForm` prepaid states.
- Propagated in the same session: CLAUDE.md (`card-account` + `transaction` amendments).

<!--
Sync Impact Report — 2026-08-13 (amendment 1.32.0)
- Version change: 1.31.0 → 1.32.0 (MINOR: a new enforceable rule about correcting a payment).
- **"The PAYMENT is correctable; the period's amount is not"**: a settled period's `paidAmount` MAY
  be corrected (`PATCH /accounts/:id/credit-statements/:statementId/payment`) — a figure entered
  wrong, or money transferred afterwards — but the period's own total MUST still come from its real
  movements (`POST .../sync`) and MUST NEVER be typed in. This does not reopen the retired manual
  amount correction: the correction is bounded by that computed total
  (`PAYMENT_EXCEEDS_REMAINING`), must be positive (`INVALID_PAYMENT_AMOUNT`), and only applies to an
  already-settled period (`STATEMENT_NOT_PAID`).
- **Every figure derived from a payment MUST move with it**, in the same `prisma.$transaction`: the
  payment movement's amount, the SOURCE account's balance (that expense is what left it), the credit
  account's `creditUsed`, and the shortfall carried into the next period — resolving/creating a
  successor when a period previously paid in full becomes short. A correction that updates one of
  these and not the rest is a defect, not a partial feature.
- Schema: none. Contract: `updateStatementPaymentSchema`.
- First application: `CreditStatement.changePaidAmount`, `UpdateStatementPaymentHandler`, and the web
  `EditStatementPaymentPanel` ("Modificar pago", offered only on a PARTIALLY_PAID period).
- Propagated in the same session: CLAUDE.md (`credit-statement` amendment).

<!--
Sync Impact Report — 2026-08-13 (amendment 1.31.0)
- Version change: 1.30.0 → 1.31.0 (MINOR: a derived status gains a value; no mechanism changes).
- **"A period settled for less than its total MUST say so"**: the carry-forward mechanism of
  1.30.0 is UNCHANGED — any payment still settles the period, freezes `amount` at the period's real
  total and rolls the shortfall into the next period — but such a period now reports
  **`PARTIALLY_PAID`** instead of `PAID`, and the UI MUST show what was actually covered
  (`paidAmount` of `amount`). Reporting "Pagada" for a period the user paid the minimum on hides a
  fact the user needs; the label is derived (`paidAmount < amount` once `paidAt` is set), never a
  stored column, and it is a TERMINAL state exactly like `PAID`: `canPay()`/`canClose()` are both
  false, so nothing becomes payable again. Derived lifecycle: OPEN → PENDING →
  (PAID | PARTIALLY_PAID).
- Consequence for any consumer: "settled" MUST be tested as `paidAt !== null` (or as
  `!state.canPay()`), never as `status === "PAID"` — the latter now silently excludes settled
  periods and would re-offer a payment.
- Schema: none. Contract: `creditStatementStatus` regains PARTIALLY_PAID.
- First application: `PartiallyPaidState`, `CreditStatement.state`, and the web
  `BillingSection`/`PayStatementPanel` ("pagado X de Y" + warning badge).
- Propagated in the same session: CLAUDE.md (`credit-statement` amendment).

<!--
Sync Impact Report — 2026-08-12 (amendment 1.30.0)
- Version change: 1.29.0 → 1.30.0 (MINOR: an enforceable banking-domain rule is REDEFINED in its
  mechanism, not removed — settlement stops being accumulated and becomes carried forward).
- **Supersedes "Settlement is accumulated, never a flag" (1.26.0) with "A period is settled once;
  the shortfall is carried forward"**: ANY payment on a billing period — the total, the account's
  minimum, or any amount between — SETTLES that period (`paidAt` stamped, `amount` frozen at the
  period's real total, not at what was paid). What the payment did not cover MUST be rolled into
  the next period as `CreditStatement.carriedOverAmount`, which is part of what that period owes
  (`totalFor(linkedSum)`), and the settled period MUST record where it went (`carriedToId`). A
  period therefore NEVER stays half-payable: the derived status is OPEN → PENDING → PAID and
  `PARTIALLY_PAID` no longer exists. Unchanged from 1.26.0: `creditUsed` is decremented by the
  amount ACTUALLY paid (the shortfall is still used credit, just owed in the next period), and an
  overpayment is REJECTED (`PAYMENT_EXCEEDS_REMAINING`), never capped.
- Carry-over MUST be a figure of its own, never a synthesized "previous balance" movement:
  reconciliation (`POST .../sync`) recomputes a period from its REAL movements, so a fake movement
  would be erased by the very feature meant to keep periods honest. For the same reason, syncing a
  period settled with a shortfall MUST move the CARRY-OVER (`carryOverDelta`, applied to the
  successor) and leave the payment movement and `creditUsed` untouched — what was paid is a
  historical fact.
- Schema: `CreditStatement.carriedOverAmount`, `CreditStatement.carriedToId`. Contract:
  `creditStatementStatus` loses PARTIALLY_PAID; `CreditStatement` gains `carriedOverAmount` and
  `carriedToId`; `remainingAmount` is always "0" once paid.
- First application: `CreditStatement.payTowards`/`receiveCarryOver`/`markCarriedTo`/`syncAmount`,
  `PayCreditStatementHandler` (`findOrCreateCarryOverTargetWithTx` + `addCarriedOverWithTx`),
  `SyncStatementHandler`, and the web `PayStatementPanel`/`BillingSection`.
- Propagated in the same session: CLAUDE.md (`credit-statement` amendment).
-->

<!--
Sync Impact Report — 2026-08-07 (amendment 1.26.0)
- Version change: 1.25.0 → 1.26.0 (MINOR: new enforceable rule under the banking-domain norms; no
  principle removed or redefined).
- Banking-domain norms gain **"Settlement is accumulated, never a flag"**: a billing period that can
  be paid in more than one go MUST accumulate what has been settled (`CreditStatement.paidAmount`)
  instead of flipping a boolean/date. Its status stays DERIVED (no stored `status` column) — OPEN →
  PENDING → PARTIALLY_PAID → PAID — and the period's `amount` FREEZES only when it is fully settled,
  because until then it is the live sum of its linked transactions. A payment MUST decrement the
  account's `creditUsed` by the amount actually paid, never by the period's total. A payment larger
  than what is still owed MUST be REJECTED (`PAYMENT_EXCEEDS_REMAINING`), never silently capped: a
  wrong figure in a money form must not be quietly "corrected". A partially paid period MUST refuse
  a manual amount correction, for the same reason PENDING already does.
- Banking-domain norms also gain **"No invented financial rules"**: a figure with no universal
  definition (here, the minimum payment) is per-account CONFIGURATION
  (`BillingSettings.minimumPaymentPercent`), never a constant baked into code. An account without it
  configured simply has no minimum, and the UI offers no such option instead of defaulting to one.
  A statement's composition (purchases vs installment charges) is DERIVED from its own linked
  transactions — never stored, never estimated; a concept the model doesn't have (interest) is not
  displayed at all.
- Schema: `CreditStatement.paidAmount`, `BillingSettings.minimumPaymentPercent`. Contract:
  `creditStatementStatus` gains PARTIALLY_PAID; `CreditStatement` gains `paidAmount`,
  `remainingAmount`, `minimumAmount`, `breakdown`; `payCreditStatementSchema` gains optional
  `amount`/`paidAt`/`reference`; `BankAccount` gains `minimumPaymentPercent`.
- First application: `PartiallyPaidState`, `CreditStatement.payTowards`, the shared
  `statement-dto.mapper.ts`, and the web `PayStatementPanel` (Total/Minimum/Other amount).
- Propagated in the same session: CLAUDE.md (`credit-statement` amendment).

<!--
Sync Impact Report — 2026-08-05 (amendment 1.25.0, extended the same day)
- Version change: 1.24.0 → 1.25.0 (MINOR: new enforceable rule under the design-system norms; no
  principle removed or redefined).
- Design-system norms gain **"One overlay family"**: every dialog in `apps/web` MUST be built from
  `shared/ui/overlay/` and MUST NOT hand-roll its own frame. `ResponsiveSurface` is the default
  (full-screen `Window` below 420px, centered `Modal` above); `ConfirmModal` is ALWAYS a modal —
  an alert must never become a full-screen screen, since it interrupts and may stack on another
  surface. A modal's backdrop MUST blur as well as darken. Header/body/footer come from
  `SurfaceChrome`, so the title, the way out and the action bar sit in the same place in every
  context; opinionated variants (`FormSurface`'s create/edit modes) are built ON TOP of the chrome
  rather than by adding flags to it. A route that becomes a full-screen screen on a phone uses
  `WindowScreen` instead of re-inventing sheet classes.
- Design-system norms also gain **"Container width, not viewport, when a sibling moves"** (measured
  width via `useElementWidth`, first applied to `TransactionTable`'s full-vs-compact switch) and
  **"Breakpoint stages"**: Tailwind's default scale with a stipulated
  meaning per step (base phone / `sm` end-of-phone / `md`+`lg` tablet / `xl` widest tablet /
  `2xl` desktop), documented in `apps/web/breakpoints.ts`, which is also the single source the JS media
  queries derive from. No custom screens, no arbitrary pixel values in classes or query strings.
- Removed: `shared/ui/dialog.tsx`, `shared/ui/confirm-dialog.tsx` (all 19 call sites migrated), and
  `CardDetailModal` — the card's detail/edit is now `CardDetailPanel` inside three shells (inline
  accordion in the desktop aside, `Drawer` on tablet, `Window` on phone).
- Propagated in the same session: CLAUDE.md (`apps/web` overlay amendment).

<!--
Sync Impact Report — 2026-08-05 (amendment 1.24.0)
- Version change: 1.23.0 → 1.24.0 (MINOR: new enforceable rule under Architecture norms; no
  principle removed or redefined).
- Architecture norms gain **"Unbounded list growth (paginated reads)"**: a list endpoint whose rows
  grow without limit MUST use keyset pagination over a *total* sort key (`(occurredAt, id)`) with an
  opaque `cursor` + `limit`, returning `{ items, nextCursor }`. Offset pagination is banned (rows are
  inserted/deleted mid-scroll, so offsets skip and repeat). An unrecognized cursor is REJECTED
  (`INVALID_CURSOR`), never treated as "start over" — that loops a paginating client forever.
  Aggregates over a paginated set (counts, sums, distinct values) MUST be computed in the database and
  served separately, never folded from whichever pages a client has loaded.
- First application: `GET /transactions` (response shape changed from a bare array to
  `{ items, nextCursor }`; `limit` omitted still returns everything, which the dashboard relies on)
  plus the new `GET /transactions/summary` and a server-side `category` filter that replaces the old
  client-side category search. Web adds `useInfiniteTransactions`/`useTransactionsSummary` and
  `shared/ui/infinite-scroll-sentinel.tsx`.
- Propagated in the same session: CLAUDE.md (`transaction` domain amendment).

Sync Impact Report — 2026-07-30 (amendment 1.23.0)
- Version change: 1.22.1 → 1.23.0 (MINOR: Principle VI gains a new, enforceable structural rule; no
  principle removed or redefined).
- Principle VI now requires **one table = one domain = one adapter**: every table in schema.prisma
  owns `src/domains/<table>/`, only its own adapter may query it, and reading a foreign table means
  composing that domain's port (never a Prisma `include`). Aggregate boundaries are explicitly
  preserved: a child table (card-account, card-limit, billing-settings, installment-payment,
  savings-entry) owns its table but not the rules over it — writes still go through the aggregate
  root. Adds the leaf/orchestration module split (`<table>.data.module.ts` vs `<table>.module.ts`)
  as the acyclicity mechanism, and cross-table atomicity stays one `prisma.$transaction` with
  `*WithTx` participants.
- Backend went from 11 business domains to 21 table-domains (+ `import`/`health`, which own no
  table). No public API/contract change; URLs unchanged.
- Propagated in the same session: CLAUDE.md, apps/api/README.md,
  docs/{english,spanish}/ARCHITECTURE.md §12a.

Sync Impact Report — 2026-07-30 (amendment 1.22.1)
- Version change: 1.22.0 → 1.22.1 (PATCH: status/clarity only, no principle added or redefined).
- Principle VI: the specs/009 rollout is COMPLETE — all 11 domains use the four layers, so the
  flat `module/controller/service/repository` skeleton is historical and must not be used for new
  code (it was previously "valid simultaneously during the rollout"). Recorded the Decorator
  (global `infra/cqrs/handler-logging.interceptor.ts`) as the required home for logging/timing
  around a dispatch, and replaced the retired `BillingGenerationService` path in the billing
  section with its command-handler/strategy replacements.
- Propagated in the same session: CLAUDE.md, docs/{english,spanish}/ARCHITECTURE.md §12a,
  docs/PENDING.md.

Sync Impact Report — 2026-07-25 (amendment 1.22.0)
- Version change: 1.21.1 → 1.22.0 (MINOR: new durable principle — Backend DDD + CQRS Architecture,
  specs/009-ddd-cqrs-architecture — `accounts` is the completed reference domain; the other 10
  domains are migrated later, one at a time, FR-017). Core Principles I-V unchanged in intent;
  this is an ADDITIONAL architecture-norm principle, not a redefinition of an existing one.
- New Core Principle VI (below): every backend domain, once migrated, MUST use four internal
  layers (domain/application/infrastructure/presentation), Command/Query separation built on
  `@nestjs/cqrs`, domain events dispatched synchronously by default, and the specific
  pattern-to-problem mapping FR-005–FR-014 in `specs/009-ddd-cqrs-architecture/spec.md` establish
  (State for multi-stage lifecycles, Strategy for growing categorical decisions, Template Method
  for the shared handler skeleton, Adapter for repositories, Facade for controllers, Decorator via
  Nest interceptors for cross-cutting concerns — Singleton/Abstract Factory/Prototype/Proxy/
  Composite are explicitly NOT hand-implemented, per FR-009/FR-014). Domains not yet migrated
  keep using the flat `module/controller/service/repository` skeleton from the Architecture norms
  below until their own migration turn — both shapes are constitutionally valid simultaneously
  during the rollout.
- Technology & Operational Constraints: `@nestjs/cqrs` recorded as a new dependency (`CommandBus`/
  `QueryBus`/`EventBus`). Tests for a migrated domain move out of `src/` into
  `apps/api/test/{unit,integration,e2e}/`, mirroring `src/domains/<domain>/<layer>/` — `test:unit`
  MUST run with zero database connections (Principle IV/SC-002).
- Full pattern + accounts reference tree: `docs/{english,spanish}/ARCHITECTURE.md` §12a. Narrative
  amendment: `CLAUDE.md`'s `accounts` section. Spec/plan/tasks: `specs/009-ddd-cqrs-architecture/`.

Sync Impact Report — 2026-07-25 (amendment 1.21.1)
- Version change: 1.21.0 → 1.21.1 (PATCH: docs-hygiene fix found by /speckit-analyze on spec 009 —
  Principle IV's "no test runner configured yet" note was stale drift, Vitest has run across all
  workspaces since specs/001). No principle content changed.

Sync Impact Report — 2026-07-25 (amendment 1.21.0)
- Version change: 1.20.0 → 1.21.0 (MAJOR-ish in scope but MINOR by semver-for-docs convention:
  replaces the one-shot "pay-credit" action with a full billing-period model — live-linked
  transactions, automatic generation via cron + button, real cross-account payments). Core
  Principles unchanged in intent; Principle II (per-user scoping) explicitly does NOT apply to the
  new system cron job, which is documented as the deliberate exception (a system-wide job, not a
  per-request query).
- Technology & Operational Constraints (accounts/transactions):
  - **New dependency `@nestjs/schedule`**, wired in a new **`src/infra/cron/`** module
    (`cron.module.ts` + `billing-generation.cron.ts`) — the cross-cutting home for every scheduled
    automation this app runs, same tier as `infra/prisma`/`infra/auth`/`infra/http`. Each
    `*.cron.ts` is a thin trigger; real logic lives in the owning domain's own service.
  - **`Transaction.creditStatementId`**: a contributing movement links, AT CREATION TIME, to
    whichever `CreditStatement` is currently OPEN for its account (`closedAt: null`) — created
    lazily on first contribution since the last close. Never reassigned by date on edit.
  - **`CreditStatement` has no stored `status`** — derived from `closedAt`/`paidAt`: OPEN (still
    accumulating, `amount` computed LIVE as the sum of linked transactions — no manual correction
    ever needed while unpaid) → PENDING (closed by generation, awaiting payment, still live) → PAID
    (`amount` frozen at pay time, only then correctable via `PATCH .../credit-statements/:id`, no
    cascade to the payment transaction or `creditUsed`).
  - **Statement generation** (`domains/accounts/application/commands/generate-statements.handler.ts`
    + the `BillingEligibilityStrategy` implementations in `domain/`) closes an OPEN statement once
    `billingCycleDay` passes, gated on eligibility (account + relevant card both ACTIVE) — shared
    verbatim by the daily cron (`GenerateAllDueStatementsCommand`, `scope: "system"`, every user's
    due accounts) and the manual "Generar facturación" button (`GenerateStatementsCommand`, one
    account).
  - **Paying a statement** (`POST /accounts/:id/credit-statements/:id/pay`) requires a real source
    bank account (any type except `CREDIT_LINE`) and atomically creates a genuine EXPENSE
    `Transaction` there (visible in its own Movimientos), decrements `creditUsed` by the
    statement's amount (not a full reset — later purchases land in the next OPEN period), and
    freezes the statement PAID.
  - Once a transaction's statement is PAID, editing/deleting that transaction never touches
    `creditUsed` again — its pool effect is already settled (mirrors the "no cascade" rule for
    correcting a paid statement's amount).
  - Web: `AccountDetailRoute` gained a Movimientos/Facturación tab switcher; the old sidebar
    `CreditPaySection` is replaced by `components/BillingSection.tsx`.

Sync Impact Report — 2026-07-25 (amendment 1.20.0)
- Version change: 1.19.0 → 1.20.0 (MINOR: billing config split into its own `BillingSettings`
  table; `AUTOMATIC` payment method locked in the UI pending payment-due-date design). Core
  Principles unchanged in intent.
- Technology & Operational Constraints (accounts):
  - **New `BillingSettings` model** (table `billing-settings`, 1:1 with `BankAccount` via a unique
    `accountId` FK, `onDelete: Cascade`): `billingCycleDay`, `paymentMethod`, and a new reserved
    `paymentDueDay` (nullable Int, unused) now live here instead of as `BankAccount` columns —
    deliberately separated so this configuration can be reviewed/maintained/searched independently
    instead of growing the accounts table. The API contract shape is unchanged (`BankAccount`
    still exposes `billingCycleDay`/`paymentMethod` as flat fields; the join is internal to
    `AccountsService`/`AccountsRepository.upsertBillingSettings`).
  - **The `AUTOMATIC` payment method is now locked in the UI** — `shared/ui/segmented.tsx` gained
    per-option `disabled`/`disabledReason`, rendered as a genuinely native-`disabled` button (no
    click handler fires at all — just a title tooltip explaining why), used by both `AccountForm`
    and the new `BillingSettingsModal` to grey out "Automático". It cannot be selected until the
    payment-due-date format is actually decided (still undefined — see `docs/PENDING.md`).
  - **New `BillingSettingsModal`**, reached via a small warning-badge icon next to the account name
    (not a full-width banner) on `AccountDetailRoute` when a credit-pool account has no billing day
    configured — opens a focused 2-field modal (billing day + payment method) instead of routing
    through the full `AccountForm` edit flow.

Sync Impact Report — 2026-07-25 (amendment 1.19.0)
- Version change: 1.18.0 → 1.19.0 (MINOR: `BankAccount.creditUsed` becomes a persisted column,
  paid down explicitly, instead of a value derived from transactions on every read — plus
  account-creation simplification). Core Principles unchanged in intent.
- Technology & Operational Constraints (accounts/transactions):
  - **`BankAccount.creditUsed` is now persisted**, seeded from `creditUsedInitial` at creation and
    mutated directly by `TransactionsService` on transaction create/update/delete (reverting the old
    contribution before applying the new one, including cross-account moves) — no longer recomputed
    via `AccountsRepository.sumsByAccount`/`TransactionsRepository.sumsForAccount` on read.
  - **`BankAccount.billingCycleDay` no longer scopes any sum to a time window** — the automatic
    per-cycle reset introduced in 1.17.0 is removed; it's now purely informational. Usage only goes
    down via the new **`POST /accounts/:id/pay-credit`**, which logs a **`CreditStatement`** row
    (`accountId`, `amount`, `paidAt` — history via `GET /accounts/:id/credit-statements`) and resets
    `creditUsed` to `0`. If the user never pays, `creditUsed` keeps accumulating — intended.
  - **New `BankAccount.paymentMethod`** (`BillingPaymentMethod`: MANUAL default/AUTOMATIC) — a stored
    preference only, `AUTOMATIC` has no functional effect yet (see `docs/PENDING.md`).
  - **Scoped to v1: the account-level shared pool only.** A card's own independent `CardLimit.used`
    (sub-limit) is unchanged — still derived from transactions the old, all-time way; migrating it to
    the same persisted+pay model is deferred (`docs/PENDING.md`).
  - **`AccountCreateModal` no longer asks for `status`, `billingCycleDay`, or `paymentMethod`** —
    every new account starts `ACTIVE`/unconfigured/`MANUAL`; all three remain editable afterward via
    `AccountForm` or the existing status-toggle button in `AccountDetailRoute`. A warning banner
    replaces the removed billing-day field when the drafted account has a credit pool.

Sync Impact Report — 2026-07-22 (amendment 1.18.0)
- Version change: 1.17.0 → 1.18.0 (MINOR: streamlines `CREDIT_LINE` account creation — no schema or
  API change, frontend-only). Core Principles unchanged in intent.
- Technology & Operational Constraints (accounts/cards):
  - **`AccountCreateModal` no longer requires a separate "add card" step to establish a `CREDIT_LINE`
    account's primary card.** A standalone credit-line account has no real bank account behind it, so
    its generic "Número de cuenta" field never fit well there; it's replaced (for this type only) by
    "Últimos 4 dígitos" + "Vencimiento" — combined with the account's own `creditLimit`/
    `creditUsedInitial` (already shown for this type), the modal constructs the primary `CreateCard`
    entry client-side and places it first in the submitted `cards[]`, so the backend's existing "first
    CREDIT card becomes primary" resolution (`CardsService`/`AccountsService.create`, unchanged) picks
    it up automatically. The modal's card-drafting section (relabeled "Tarjetas adicionales" for this
    type) is therefore always additional-only for `CREDIT_LINE` going forward.
  - **Unaffected:** editing an existing account (`AccountForm`) and any OTHER account type growing an
    add-on credit card (e.g. `CHECKING`) still go through the normal `CardsAside` → "Añadir tarjeta"
    flow exactly as before — this streamlining is scoped to creating a NEW `CREDIT_LINE` account only.
  - `AccountCreateModal` also gained error-toast handling on its create mutation (previously silent on
    failure) — needed now that this flow can reject with more validation codes (`CARD_LIMIT_REQUIRED`,
    invalid last4/expiry) at creation time.

Sync Impact Report — 2026-07-22 (amendment 1.17.0)
- Version change: 1.16.0 → 1.17.0 (MINOR: adds statement billing cycles to the credit model, plus a
  same-scope correctness fix). Core Principles unchanged in intent.
- Technology & Operational Constraints (accounts/cards/transactions):
  - **New `BankAccount.billingCycleDay`** (nullable Int, 1-28). Once set, every derived credit-usage
    number (`creditUsed`, a card's `ownUsed`, a card's own `CardLimit.used`) is scoped to the CURRENT
    billing cycle — since the most recent occurrence of that day-of-month, computed by
    `apps/api/src/domains/accounts/billing-cycle.ts`'s `currentCycleStart(billingCycleDay, now)` — instead
    of all-time. Usage genuinely resets each cycle for BOTH display and enforcement (a transaction that
    would have exceeded the limit last cycle can succeed again once the new cycle starts): transactions
    are never deleted, they simply stop counting toward the current limit once the next cut-off passes.
    `null` (the default, backward compatible with every existing account) keeps the prior all-time
    behavior. One billing day per account, applied uniformly to every card sharing it (one statement
    covers the whole account) — a card has no billing day of its own. The seed values
    (`creditUsedInitial`, a `CardLimit`'s `usedInitial`) are NOT reset per cycle — there's no per-cycle
    seed, only an account/card-level one, so they're still added on top of every cycle's computed sum
    (a known, documented simplification, not a gap this amendment tries to close).
  - **Correctness fix bundled with this feature:** `TransactionsRepository.sumsForAccount` (enforcement)
    and `AccountsRepository.sumsByAccount` (display) previously summed **every** transaction on an
    account toward its credit pool, with no filter on which card (if any) was used. That was harmless
    for a standalone `CREDIT_LINE` account (every transaction on it already is a credit-line one, by
    construction — an EXPENSE there always carries a CREDIT card, an INCOME is a payment) — but wrong
    for any OTHER account type that merely grew an add-on credit card: ordinary day-to-day banking
    (debit-card spend, cash, salary/other income) was incorrectly counted, in the worst observed case
    driving a displayed `creditUsed` to a large negative percentage on an account with substantial
    unrelated income. Fixed by requiring, for non-`CREDIT_LINE` accounts, that only EXPENSE transactions
    via a pool-sharing CREDIT-kind card count; income is never subtracted for this case since the app
    has no mechanism to record "a payment toward this specific add-on card" apart from ordinary account
    income (income never carries a card at all, per the existing movement rules) — a documented
    limitation carried forward, not newly introduced.
  - Frontend: `AccountCreateModal` and `AccountForm` gained a "Día de facturación" field (1-28, optional,
    digits-only, clamped to ≤28), shown whenever the account has (or is drafted to have) a credit pool.

Sync Impact Report — 2026-07-19 (amendment 1.16.0)
- Version change: 1.15.0 → 1.16.0 (MINOR: per-card usage display for pool-sharing cards). Core
  Principles unchanged in intent.
- Technology & Operational Constraints (accounts/cards):
  - **New derived contract field `Card.ownUsed`** (moneyString): a CREDIT card's own
    Σexpense−Σincome in the account's own currency, computed regardless of whether the card shares
    the account pool or carries its own `CardLimit`. Motivation: when several cards share the same
    account pool, every one of them previously displayed the identical fully-combined
    `account.creditUsed` figure — correct arithmetically (they DO share one pool) but confusing,
    since it read as "this card individually spent X" rather than "the shared pool X of the group
    is at". `AccountVisualCard` now shows `card.ownUsed` (not `account.creditUsed`) as a
    pool-sharing card's "used" figure, still against the shared `creditLimit` as the denominator;
    the no-`card` account-level tile is the only place the true combined total is still shown.
  - `ownUsed` has no seed baseline (unlike `creditUsedInitial`/`CardLimit.usedInitial`) — there is
    nowhere to attribute a pre-existing, not-transaction-backed balance to one specific
    pool-sharing card, so such a seed only ever shows up in the account's own combined
    `creditUsed`, never split across `ownUsed` values. Documented as a known limitation, not a bug.

Sync Impact Report — 2026-07-19 (amendment 1.15.0)
- Version change: 1.14.0 → 1.15.0 (MINOR: extends the primary-card credit model with
  multi-currency pools, plus a same-scope correctness fix). Core Principles unchanged in intent.
- Technology & Operational Constraints (accounts/cards/transactions):
  - **The primary card can now also carry `CardLimit` rows — but only for currencies OTHER than
    the account's own.** The account's own currency stays exclusively mirrored via
    `BankAccount.creditLimit`/`creditUsedInitial` (never duplicated as a `CardLimit` row for the
    primary); any additional currency the user enters on the primary (optional) becomes a real,
    independent `CardLimit` row — same mechanism a non-primary card's "tope propio" already uses,
    still no FX conversion, so never cross-checked against the account's own-currency pool.
    `CardsService.resolveCreditLimits` and `AccountsService.create`'s inline `cards[]` path both
    split `input.limits` this way (one entry matching the account's currency → mandatory, mirrored;
    the rest → `CardLimit` rows).
  - **New derived contract field `BankAccount.creditPools: {currency, limit, used}[]`** — the
    account's own-currency pool plus, if the primary card carries any, its extra-currency pools.
    A non-primary card's own sub-limit is NOT rolled up here (stays scoped to that card alone).
    Empty for non-credit accounts.
  - **Correctness fix (real bug, not just new-feature plumbing):** `TransactionsRepository
    .sumsForAccount` and `AccountsRepository.sumsByAccount` previously summed a bank account's
    shared-pool usage **without scoping by currency at all**, and excluded a card from that sum if
    it had *any* `CardLimit` row regardless of currency. Both were latent (harmless while a card's
    `CardLimit` rows, if any, always meant "fully independent, single currency"), but became a real
    bug the moment a SINGLE card could be pool-sharing in one currency while independently-limited
    in another (exactly what the primary + extra-currency change above introduces) — a card's
    other-currency spend would have inflated the account's own-currency `creditUsed`. Both methods
    are now scoped to the account's own currency, and the "independent card" exclusion checks for a
    `CardLimit` in *that specific currency*, not "any currency."
  - Frontend: `CardForm`'s primary-card branch gained an optional, always-visible "Topes en otras
    monedas" repeatable section (reusing the same currency/amount row UI as the additional-card
    "Tope propio" section, but excluding the account's own currency from its picker). `CardDetailModal`
    shows a small list of a card's non-account-currency `CardLimit`s (covers both the primary's extras
    and a non-primary card's own sub-limit in another currency). `AccountDetailRoute` shows a
    "Topes por moneda" card listing every entry in `creditPools` whenever there's more than one.
  - Amount inputs across `CardForm`/`AccountCreateModal`/`AccountForm` now display locale-grouped
    thousands (e.g. "3.000.000") while typing, via a shared `shared/lib/amountInput.ts` helper
    (extracted from the pre-existing transaction-amount-field pattern); these fields became
    integer-only in the process (matches the transaction amount field's existing convention) to
    avoid ambiguity between a grouping separator and a decimal separator for `es-CL`.

Sync Impact Report — 2026-07-18 (amendment 1.14.0)
- Version change: 1.13.0 → 1.14.0 (MINOR: revised the accounts/cards credit model a FOURTH time —
  supersedes 1.13.0's "any card may carry an optional sub-limit" shape with a "primary card mirrors
  the account" shape, per a same-day product decision from a definitive design mockup). Core
  Principles unchanged in intent.
- Technology & Operational Constraints (accounts/cards/transactions):
  - **`CardAccount.isPrimary`** (new boolean, `@default(false)`): the account's FIRST CREDIT-kind card,
    assigned automatically (never user-toggled) — at most one `true` per account, irrelevant for
    DEBIT/PREPAID. The primary card's limit **IS** the account's own `creditLimit`/`creditUsedInitial`
    — edited from either side (the account's own edit form, or the primary card's edit form), same
    underlying value, no `CardLimit` row of its own (`limits` is always `[]` for the primary).
  - **Every CREDIT card must resolve to a determinate limit before saving** (mandatory, enforced in
    `CardsService.resolveCreditLimits` / `AccountsService.create`'s inline `cards[]` path): the first
    CREDIT card on an account requires a limit in the account's own currency (becomes primary, writes
    through to `BankAccount.creditLimit`/`creditUsedInitial`); a *second-or-later* CREDIT card chooses,
    via new `createCardSchema.usesAccountPool` (boolean, default `true`), between sharing the account
    pool (no `CardLimit` rows) or `false` = its own independent sub-limit ("tope propio", one
    `CardLimit` row per currency, still capped against the account pool in the account's own currency
    via `CARD_SUBLIMIT_EXCEEDS_ACCOUNT`). Missing/zero limit where one is required throws the new
    `CARD_LIMIT_REQUIRED`. The `CardLimit` model itself (table `card-limit`, reinstated in 1.13.0) is
    unchanged in shape — only *when* a card gets one, and what "no row" now specifically means (either
    "this is the primary" or "this additional card shares the pool"), changed.
  - Editing an existing primary card without re-entering `usedInitial` (the frontend never surfaces
    that field) preserves the account's current `creditUsedInitial` instead of resetting it to `"0"` —
    a correctness fix alongside this redesign, since the old code always defaulted to `"0"` on write.
  - Frontend: `CardForm` is a 3-state UI now — non-CREDIT (no limit section), CREDIT-becomes-primary
    (one mandatory amount field in the account's currency), CREDIT-additional (a "Cupo de la
    cuenta"/"Tope propio" `Segmented` toggle, the latter revealing the existing repeatable
    currency/amount rows). `AccountCreateModal`'s account-level cupo fields become read-only/derived
    from the drafted primary card's own limit once one exists (mirrors 1:1, no independent input);
    `AccountForm` (editing an existing account) disables its cupo fields once a primary card exists,
    with a hint pointing at editing via the card instead. `AccountVisualCard`/`DraftCardTile` show a
    small "Principal"/"Adicional" badge next to a CREDIT card's name.
  - No new error codes beyond `CARD_LIMIT_REQUIRED`; `CARD_SUBLIMIT_EXCEEDED`/`CARD_SUBLIMIT_EXCEEDS_ACCOUNT`
    from 1.13.0 remain in active use for the "tope propio" path.

Sync Impact Report — 2026-07-18 (amendment 1.13.0)
- Version change: 1.12.0 → 1.13.0 (MINOR: revised accounts/cards model a third time — reinstates a
  card-level credit sub-limit, deliberately reversing amendment 1.5.0's simplification, per a live
  2026-07-18 product decision). Core Principles unchanged in intent.
- Technology & Operational Constraints (accounts/cards/transactions):
  - **`CardLimit` model reinstated** (table `card-limit`, one row per `(cardId, currency)`): `limitAmount`
    + `usedInitial` (seed), with a derived `used = usedInitial + Σexpense − Σincome` on that card+currency
    — same reconciliation pattern as the account's own `creditUsed`. Unlike the 1.4.0 attempt this
    amendment supersedes again, there is **no `parentCardId`/primary-secondary hierarchy** — a card either
    has its own `CardLimit` row(s) or it doesn't; a card with none simply draws on the full account pool.
    "Primary vs. secondary" is purely a naming convention in card names now, not a data relationship.
  - **The account-level pool is still the master/shared cap** — unchanged from 1.5.0 — but is no longer
    exclusive to `CREDIT_LINE`: **any cardable account that grows a CREDIT-kind card** (e.g. a CHECKING
    account's bank add-on credit card) gets the same `creditLimit`/`creditUsedInitial`/derived `creditUsed`
    treatment. A card's own sub-limit (if set, for a given currency) is an *additional, narrower* cap on
    top of the account pool, never a substitute for it — both are checked on every relevant transaction.
  - Setting a card's sub-limit in the **account's own currency** cannot exceed the account's `creditLimit`
    (`CARD_SUBLIMIT_EXCEEDS_ACCOUNT`, checked in `CardsService`); limits in other currencies aren't
    cross-checked against it (no FX conversion anywhere in this app — same stance as `extraCurrencies`).
  - Error codes restored: `CARD_SUBLIMIT_EXCEEDED` (a transaction exceeds the card's own sub-limit) is
    back in active use; `PARENT_CARD_INVALID` from 1.4.0 was NOT reinstated (no parent/secondary relation
    exists to validate). New: `CARD_SUBLIMIT_EXCEEDS_ACCOUNT`.
  - Frontend: `CardForm` gained an optional "topes por moneda" repeatable section (CREDIT kind only);
    `AccountCreateModal`/`AccountForm` show the account-level cupo fields whenever the account is a
    `CREDIT_LINE` OR has gained a CREDIT card (previously CREDIT_LINE-only); `AccountVisualCard` shows a
    card's own sub-limit progress when set, else falls back to the account pool.

Sync Impact Report — 2026-07-16 (amendment 1.12.0)
- Version change: 1.11.0 → 1.12.0 (MINOR: full profile-page redesign from a definitive design file,
  specs/008 "Perfil de Usuario"; also records a new durable workflow convention). Core Principles
  unchanged in intent.
- Technology & Operational Constraints:
  - `User` gains `phone`, `hideBalances` (real, partial coverage), `monthlyBudgetTarget` (money),
    `billingCycleStartDay`, `extraCurrencies` (`String[]`, selection only — no live FX), and
    `budgetAlertThreshold` (%, UI-only threshold). New shared primitive `shared/ui/collapsible-
    section.tsx` — Profile's configuration sections are now collapsible accordions, closed by default.
  - New sections `PlanBillingSection` and `DataPrivacySection` are **intentionally pure placeholders**
    (fixed example data, every action a no-op) — billing/plans, open-banking bank sync, data export,
    and automated backups are out of scope; no infrastructure for any of them exists in this project.
    `SecuritySection` similarly gained inert passkey/sessions rows.
- **New Development Workflow convention (Principle V extension)**: when a feature ships a
  visually-complete but non-functional/placeholder section, or a feature with only partial coverage
  (e.g. a preference wired into some but not all applicable call sites), it MUST be catalogued in
  **`docs/PENDING.md`** (a single project-wide living document, not one per feature — it's project
  history, not spec content) — what looks real but isn't, and what "real" would require. This is not
  optional documentation; silently shipping a convincing-looking no-op is a defect class this
  constitution now explicitly guards against (see `docs/PENDING.md`'s "Perfil de usuario" section for
  the reference example).

Sync Impact Report — 2026-07-16 (amendment 1.11.0)
- Version change: 1.10.0 → 1.11.0 (MINOR: major stack-version bump — NestJS 10 → 11 (Express 5) —
  dependabot PR #5, evaluated then implemented). Core Principles unchanged in intent.
- **NestJS 11 / Express 5**: `@nestjs/jwt`'s `JwtSignOptions.expiresIn` is now `jsonwebtoken`'s own
  `StringValue | number` (from the `ms` package) instead of a generic `string`, breaking
  `AuthService.issueTokens` (`apps/api/src/domains/auth/auth.service.ts`) — fixed with a small
  `expiresIn()` helper that types the env-sourced duration string as `StringValue`. Verified against
  a real server, not just CI: login, `/auth/me`, a real nested `:id` route, and the refresh-token
  rotation flow all worked end-to-end (JWT sign/verify, httpOnly cookies). No route in this codebase
  uses wildcard or optional-segment patterns, so Express 5's path-to-regexp changes don't apply here.

Sync Impact Report — 2026-07-16 (amendment 1.10.0)
- Version change: 1.9.0 → 1.10.0 (MINOR: major stack-version bump — React 18 → 19, react-i18next 15 → 17
  — dependabot PR #8, evaluated then implemented). Core Principles unchanged in intent.
- **React 19**: `apps/web` bumped straight through — no compatibility shims needed (typecheck, all 67
  unit/component tests, and build were clean with no source changes). Manually smoke-tested in a real
  browser against the real API/DB: login, every domain route (Panel, Cuentas, Movimientos, Cuotas,
  Deudas, Ahorros, Inversiones), and the sidebar theme toggle — all rendered and behaved correctly.
- **i18next 26**: dependabot's `react-i18next` group bump (15 → 17) required `i18next >= 26.2.0` as a
  peer, but the group didn't include `i18next` itself (left at 24.2.0) — a dependabot grouping gap, not
  a real conflict. Bumped `i18next` to `^26.3.6` alongside it; resolves the `keyFromSelector` export
  error that otherwise broke 10 test suites.

Sync Impact Report — 2026-07-16 (amendment 1.9.0)
- Version change: 1.8.0 → 1.9.0 (MINOR: major stack-version bump — Prisma 6 → 7 — dependabot PR #9,
  evaluated then implemented). Core Principles unchanged in intent.
- **Prisma 7**: `datasource.url` in `schema.prisma` is no longer accepted (Prisma 7 breaking change).
  `apps/api` now connects via the **`@prisma/adapter-pg`** driver adapter, constructed with
  `DATABASE_URL` (read through `ConfigService`) and passed to the `PrismaClient`/`PrismaService`
  constructor; the CLI (validate/generate/db push) reads the same `DATABASE_URL` via a new
  `apps/api/prisma.config.ts` (`defineConfig` + `env()` from `prisma/config`). `apps/api/prisma/seed.ts`
  constructs its own adapter identically. `prisma db push` no longer accepts `--skip-generate`
  (removed in Prisma 7); `scripts/db-reset.mjs` updated accordingly. No schema/model changes — this is
  a connection-mechanism migration only, verified against a real Postgres instance (db push + seed +
  a live query), not just CI.

Sync Impact Report — 2026-07-15 (amendment 1.8.0)
- Version change: 1.7.0 → 1.8.0 (MINOR: corrects the 1.7.0 identifier-type design before it shipped
  further — same specs/008 feature, not a new one). Core Principles unchanged in intent.
- Technology & Operational Constraints:
  - Which national-identity document type(s) a country supports is now **data**, not a fixed global
    enum list assumed valid everywhere: new join `CountryIdentifierType` (mirrors `CountryCurrency`'s
    `Country ↔ Currency` shape exactly — `countryId` + `identifierType` + `isPrimary`, unique pair).
    A country may support more than one type (e.g. RUT + passport). `identifierTypeSchema` moved from
    `auth` to `reference` (packages/contracts) — it's reference/lookup vocabulary shared by `Country`
    and `User`, not auth-specific. `reference.Country` now exposes `identifierTypes` (primary first).
  - The web edit form's identifier-type options now come from the selected country's own
    `identifierTypes`, falling back to the full vocabulary only when no country is set (covers
    pre-existing data saved before a country was chosen). Seeded via the same
    country↔currency-link pattern in `prisma/seed.ts`.

Sync Impact Report — 2026-07-15 (amendment 1.7.0)
- Version change: 1.6.0 → 1.7.0 (MINOR: personal-info expansion of specs/008 "Perfil de Usuario" —
  country/address/birth date/national identifier). Core Principles unchanged in intent.
- Technology & Operational Constraints:
  - `User` gains `countryId` (FK → `Country`, reusing the existing reference table), structured
    address (`addressStreet`/`addressCity`/`addressRegion`/`addressPostalCode`, all free text),
    `birthDate`, and a generalized national-identity pair `identifierType` (`IdentifierType`:
    RUT/DNI/PASSPORT/OTHER) + `identifierValue` — not a Chile-only `rut` field, to support users
    identifying with other countries' documents too. All optional; purely informational today (no
    billing/KYC feature consumes them).
  - **New validation rule**: `identifierValue` is check-digit validated (módulo 11) only when
    `identifierType === "RUT"` (`packages/contracts/src/auth/rut.ts`, `isValidRut`). Other identifier
    types have no universal format and are accepted as free text.
  - **Contract exposes both a derived and a raw form of the same fact**: `birthDate` (ISO date string)
    for edit-form hydration, and `age` (derived) for display. The Profile view only ever renders `age`
    — precedent: hiding a sensitive exact value from the default view is a **UI** choice, the API
    still returns the real data to the account's own authenticated owner (no server-side redaction of
    a user's own data).
  - **`packages/contracts` gained a Vitest suite** (`"test": "vitest run"`, `vitest` devDependency) —
    it previously had none, unlike `apps/api`, `apps/web`, and `packages/money`. Closes that gap for
    this package going forward; new contract-level validators (like `isValidRut`) belong here.

Sync Impact Report — 2026-07-15 (amendment 1.6.0)
- Version change: 1.5.1 → 1.6.0 (MINOR: new user-facing capability from specs/008 "Perfil de Usuario"
  — data-model + auth-mechanism expansion). Core Principles unchanged in intent.
- Technology & Operational Constraints:
  - `User` gains `preferredCurrency`, `locale`, `dateFormat`, `theme`, `status` (`UserStatus`:
    ACTIVE/DISABLED), `createdAt`. No new backend domain/module — folded into the existing `auth`
    domain, since `User` already lives there and no other responsibility justifies a separate module.
  - **Account deactivation is a real auth-mechanism change**: `JwtAuthGuard` now performs a per-request
    DB check (`status === ACTIVE`) in addition to JWT signature verification, and `AuthService.
    validateCredentials`/`rotateFromRefresh` reject `DISABLED` accounts (`ACCOUNT_DISABLED`). A prior
    behavior where a disabled account could keep using an already-issued access token until its
    natural ~15min expiry is explicitly rejected — deactivation must take effect on the account's next
    authenticated request, not wait for token expiry.
  - New endpoints on `auth`: `PATCH /auth/me`, `POST /auth/me/password`, `PATCH /auth/me/preferences`,
    `POST /auth/me/deactivate` (soft-disable only — no data deletion; a defense-in-depth Prisma `P2002`
    catch guards the email-uniqueness pre-check against a concurrent-write race). New error codes
    `INVALID_CURRENT_PASSWORD`, `ACCOUNT_DISABLED`.
  - **Bugfix recorded as a constraint going forward**: `AllExceptionsFilter` (`infra/http`) previously
    discarded every domain-specific error `code` thrown on an exception, replacing it with a generic
    status-derived code (e.g. a real `EMAIL_TAKEN` conflict reached the client as plain `CONFLICT`).
    Fixed to preserve the thrown `{code, field}` when present, falling back to the generic mapping only
    when none was thrown. This must not regress — it silently broke every specific error code app-wide,
    not just this feature's.
  - Frontend gains a new domain `apps/web/src/domains/profile` (route `/profile`) and a new shared
    primitive `shared/ui/switch.tsx`. The theme preference (previously `localStorage`-only) is now also
    persisted per-user server-side; `localStorage` remains the pre-auth/first-paint source of truth.

Sync Impact Report — 2026-07-02 (amendment 1.5.0)
- Version change: 1.4.0 → 1.5.0 (MINOR: revised accounts/cards model — supersedes the 1.4.0
  secondary-card sub-limit design before it shipped). Core Principles unchanged in intent.
- Technology & Operational Constraints (accounts/cards/transactions):
  - `AccountType` enum redefined: **CHECKING, SIGHT, SAVINGS, INVESTMENT, CREDIT_LINE, CASH**
    (removed VISTA→SIGHT, CREDIT_CARD/DEBIT_CARD/OTHER; added INVESTMENT, CREDIT_LINE).
  - **A standalone credit card is modeled as a `CREDIT_LINE` account** (the credit line lives in the
    account). The credit pool moved from the card to the account: `BankAccount.creditLimit` +
    `creditUsedInitial` (seed); derived `creditUsed = creditUsedInitial + Σexpense − Σincome`.
  - `Card` is now a pure payment instrument (plastic) that ALWAYS belongs to an account: `kind`
    (`CardKind`: CREDIT/DEBIT/**PREPAID**), `isActive`; **`CardLimit` model removed**, and the 1.4.0
    `parentCardId`/sub-limit secondary mechanism removed (secondaries = multiple cards on one
    credit-line account sharing its pool). Error codes reduced to CARD_REQUIRED, CARD_NOT_ALLOWED,
    CARD_ACCOUNT_MISMATCH, CARD_LIMIT_EXCEEDED (dropped CARD_SUBLIMIT_EXCEEDED, PARENT_CARD_INVALID).
  - Transactions: EXPENSE on a CREDIT_LINE account requires a card and is enforced against the
    account's credit pool; on other non-cash accounts the card is optional.
  - **Docker dev DB + reset workflow:** added `docker-compose.yml` (Postgres) and `pnpm db:reset`
    (`scripts/db-reset.mjs`) — destroy volume → recreate → `db push` → seed. Still no migrations folder.
  - **Persistence naming rule (1.5.1):** DB tables are **kebab-case via `@@map`** (models stay
    PascalCase). Renamed models `Card → CardAccount`, `WalletItem → WalletItemDashboard`. Removed the
    dead NextAuth tables (`Account`/`Session`/`VerificationToken`) — auth is JWT email+password only.
    Rule recorded under Architecture norms.

Sync Impact Report — 2026-07-02 (amendment 1.4.0)
- Version change: 1.3.0 → 1.4.0 (MINOR: data-model + business-rule expansion from specs/007
  "Rediseño Cuentas y Movimientos con tarjetas secundarias"). Core Principles unchanged in intent.
- Technology & Operational Constraints (accounts/cards/transactions domains):
  - `BankAccount` gains `accountNumber` (bank account number — free text, stored/shown in full; the
    "only last-4 / no PAN/CVV" rule applies ONLY to `Card`).
  - `Card` gains a self-relation `parentCardId` (secondary/additional cards, one level, onDelete Cascade).
    A secondary CREDIT card shares its primary's credit pool with its own sub-limit; a secondary DEBIT
    card is just another card on the same account (no pool).
  - `CardLimit.used` (previously a stored, user-set value) is replaced by `initialUsed` (seed) + a
    DERIVED reconciled `used = initialUsed + Σ credit EXPENSE`; a primary aggregates its secondaries.
    Mirrors the account initialBalance/currentBalance pattern (Principle I still holds — decimal only).
  - Transactions: bank required on new movements; non-cash EXPENSE requires a card, INCOME/cash forbid one;
    credit expenses enforced against sub-limit + shared pool. New language-agnostic error codes: CARD_REQUIRED,
    CARD_NOT_ALLOWED, CARD_ACCOUNT_MISMATCH, CARD_LIMIT_EXCEEDED, CARD_SUBLIMIT_EXCEEDED, PARENT_CARD_INVALID.
  - DB workflow note: the repo currently has no `prisma/migrations` folder and syncs schema via
    `prisma db push` ("Database schema is up to date"); the specs/007 schema change was applied with a
    data-preserving SQL backfill (`initialUsed = used`) then `db push`.

Sync Impact Report — 2026-06-21 (amendment 1.3.0)
- Version change: 1.2.0 → 1.3.0 (MINOR: recorded post-merge reality — monorepo merged to `main`;
  two new business domains (recurring, wallet); the design-system redesign and its approved
  frontend libraries). Core Principles unchanged in intent.
- Technology & Operational Constraints:
  - Business domains expanded from 8 to 10: added **recurring** (RecurringExpense — subscriptions/
    rent/periodic payments, next-due computed) and **wallet** (WalletItem — user-curated dashboard
    cards/accounts, drag-reorder). accounts now also exposes a per-day `balanceSeries` + `balanceChangePct`.
  - Approved frontend libraries recorded: **Recharts** (charts), **sonner** (toasts), **@dnd-kit**
    (drag-and-drop), **Geist** via `@fontsource-variable/geist` (typography). Design tokens gained the
    **clay `--accent`** channel.
  - Migration status: specs/001 monorepo **merged to `main`** (PR #1); legacy Next.js app removed.
- Known drift (pending wording refresh, not a behavior change): Principles II and III still cite
  legacy Next.js specifics (`app/api/**/route.ts`, `auth()`, `messages/*.json`, `next/link`,
  `@/i18n/navigation`). Intent holds; the mechanisms are now NestJS `JwtAuthGuard`/`@CurrentUser`
  and the web app's `src/i18n` es/en catalogs.

Sync Impact Report — 2026-06-14 (amendment 1.2.0)
- Version change: 1.1.0 → 1.2.0 (MINOR: added explicit, enforced Architecture norms — domain-first,
  one-source-of-truth shapes, one-way deps via check:boundaries, zod validation; updated Definition
  of Done to the real gates; migration now implemented on branch 001, pending merge). Principles unchanged.

Sync Impact Report — 2026-06-14 (amendment 1.1.0)
- Version change: 1.0.0 → 1.1.0 (MINOR: redefined Technology & Operational Constraints to the
  ratified target architecture; recorded Vitest as the chosen test runner). Core Principles
  unchanged. Driven by specs/001-api-frontend-monorepo (plan approved).
- Technology & Operational Constraints: now describes the target monorepo (apps/api NestJS +
  apps/web Vite/React + packages/* shared) with pnpm+Turborepo and backend-issued JWT (httpOnly).
  Migration is tracked by specs/001 and performed on a dedicated branch; the pre-migration single
  Next.js app remains on `main` until that branch passes its done-state and merges.
- Principle IV: Vitest selected as the single runner — the chosen means to close TODO(TEST_RUNNER)
  (still open until set up during the migration).

Sync Impact Report — initial ratification
- Version change: (template) → 1.0.0
- Ratification: initial adoption (first ratification)
- Principles defined:
  1. Money Precision (NON-NEGOTIABLE)
  2. Per-User Data Isolation (NON-NEGOTIABLE)
  3. i18n Parity (NON-NEGOTIABLE)
  4. Test-First / TDD (NON-NEGOTIABLE) — current gap recorded: no test runner yet
  5. Spec-Driven Development & Living Memory (NON-NEGOTIABLE)
- Added sections: Technology & Operational Constraints; Development Workflow & Quality Gates; Governance
- Removed sections: none (template placeholders replaced)
- Templates reviewed:
  ✅ .specify/templates/plan-template.md — Constitution Check gate is generic; compatible
  ✅ .specify/templates/spec-template.md — no constitution-driven mandatory sections to change
  ✅ .specify/templates/tasks-template.md — task categories compatible (testing tasks supported)
  ✅ CLAUDE.md — SDD + memory-sync rule already present and aligned
- Deferred TODOs:
  ⚠ TODO(TEST_RUNNER): no test runner configured in the repo. Principle IV (TDD) is the
    mandated standard but is NOT yet satisfied. Set up a test runner (e.g. Vitest) before
    or as the first task of the next feature, then drop this note.
-->

# FinanceApp Constitution

FinanceApp is a personal-finance web application (individual/household use) for tracking
income and expenses, installments, debts, savings goals, bank accounts, investments (ETF +
remunerated accounts), and Excel import. This constitution encodes the non-negotiable
principles and operating rules that every spec, plan, and implementation MUST honor. The
code is the source of truth; this document governs how the code is allowed to change.

## Core Principles

### I. Money Precision (NON-NEGOTIABLE)

All monetary values MUST use `decimal.js` in business logic and `Prisma.Decimal` in
persistence, at the schema-defined precisions (e.g. `Decimal(18,4)`). Floating-point
arithmetic on money (JavaScript `number` for amounts, rates, or balances) is FORBIDDEN.
Rounding MUST be explicit and consistent with the stored precision.

Rationale: a finance app is only trustworthy if totals reconcile to the cent. Binary
floats silently lose precision and corrupt balances, interest, and amortization.

**An instalment is money someone can actually transfer.** Every split of a total into
instalments (instalment plans, debts paid in cuotas) MUST round each instalment — principal and
interest — to the currency's minor unit (`currencyScale`: CLP 0, USD 2, CLF 4), with the LAST
instalment absorbing the remainder so they sum exactly to the total: 64.990 CLP in 3 is
21.663 + 21.663 + 21.664, never 21.663,3333 ×3. There is ONE implementation,
`equalPrincipalSchedule({ …, currency })` in `@finance/money`, called by the server aggregates
and by every client preview alike.

**An unpaid remainder is a figure, never a rewrite.** When a payment fails to cover what was owed,
the shortfall MUST be carried onto the next unpaid item as a column of its own
(`CreditStatement.carriedOverAmount`, `InstallmentPayment.carriedOverAmount`); the SCHEDULE — the
amounts and dates originally agreed — MUST NOT be rewritten to absorb it, and a surplus MUST flow
forward without ever leaving an item owing a negative amount. One mechanism for "what you didn't
cover", not one per domain. Corollary: the LAST item of a sequence has no successor to carry into, so
a short payment there does NOT settle it — it keeps its partial credit and stays payable, because a
shortfall counted both on the item and on its carry is the same debt twice.

**The carry chain lives at whichever level actually receives the payment — never at both.** A
sequence's items are settled one PAYMENT at a time, and the carry-over MUST attach to the level that
payment lands on, not to a level beneath it that never received one. A credit-card instalment plan
is the case that makes this concrete: nobody pays an instalment on its own — the payment lands on the
STATEMENT PERIOD, so the shortfall carries period-to-period (`CreditStatement.carriedOverAmount`), and
every instalment that period billed is marked settled once the period is settled, in full or short,
because the debt already lives in exactly one place — the successor period. Recording it a second
time on the instalment (`InstallmentPayment.carriedOverAmount`, which stays "0" for such a plan) would
be the same debt twice, exactly what this Principle already forbids; for every OTHER kind of plan,
where a payment lands on the instalment directly, the carry-over stays there instead, unchanged. The
last-item corollary above still holds at whichever level the payment actually lands on: a statement
period always has a successor to carry into (one is created if none is open), so it is never the
"last item" the corollary describes — that case remains exclusive to an instalment paid on its own.

**Declare an irreversible impact with the code that applies it.** An operation that deletes real
movements or moves real balances MUST state, before confirming, what it will undo — and that
statement MUST come from the SAME function the operation runs, never from a second implementation
that can drift from it. A confirmation describing an effect that did not happen is worse than no
confirmation at all.

### II. Per-User Data Isolation (NON-NEGOTIABLE)

Every data read and write MUST be scoped by the authenticated `userId`. Every HTTP entry point
MUST be protected by `JwtAuthGuard` and take that identity from `@CurrentUser` — never from a
body, a query string or a path parameter — returning `401` when there is no valid session
cookie or the account is no longer `ACTIVE`. Every command and query carries the `userId`, and
every Prisma adapter applies it to the query ITSELF (`where: { id, userId }`, or the parent
chain `where: { id, account: { userId } }` for a table whose rows exist only inside another
aggregate) — never as a check performed after an unscoped read. No query may return, and no
mutation may touch, another user's data. A `scope: "system"` command (the billing cron's batch
generation) is the ONLY exception and MUST be named and typed as such at its call site.

Public reads of global reference data (2.7.0): a `GET` that reads ONLY a table with no `userId`,
whose rows describe no person, MAY skip `JwtAuthGuard` when it lives on its own route under
`/public/…`, reads no cookie, writes nothing, and its authed counterpart (if any) keeps its guard.
Each such route MUST be named here. Today: `GET /public/exchange-rates` (specs/033). The auth flows
that work before a session exists (sign-in, session status, password reset, email links) are a
separate, pre-existing category and are not covered by this clause.

Rationale: financial data is sensitive and personal. A single unscoped query is a data
breach. Isolation is enforced at every entry point, not assumed.

El scoping de la lectura no basta. Todo identificador de otra entidad que llegue en el cuerpo de
un request y vaya a persistirse como FK MUST ser verificado como propiedad del usuario
autenticado ANTES de escribirse. Aceptar y persistir una referencia ajena es una violación de
aislamiento aunque ninguna lectura la siga todavía. La ausencia de un recurso propio y la
existencia de uno ajeno MUST ser indistinguibles: un resolver de ownership que devuelve null no
puede conflarse con "el campo venía vacío".

### III. i18n Parity (NON-NEGOTIABLE)

Every user-facing string MUST exist in BOTH languages under identical keys, in the catalog that
owns it: strings shared by the app and the public site in `packages/i18n/src/{es,en}.json`
(`@finance/i18n`, parity enforced by `packages/i18n/src/parity.test.ts`); the public site's own
`landing.*` strings in `apps/landing/src/i18n/{es,en}.json` (its own parity test). The API never
returns localized text (it answers language-agnostic error codes the web maps to `errors.<CODE>`).
The app navigates with react-router (`Link`/`NavLink`/`useNavigate`); the public site is static
pages, one per language under `/es/…` and `/en/…`. Default locale is `es`.

Rationale: the app ships Spanish and English as first-class. A key present in one catalog
but missing in the other is a user-visible defect (raw key or crash).

### IV. Test-First / TDD (NON-NEGOTIABLE)

Tests are written before implementation and follow Red-Green-Refactor: write a failing test,
make it pass, refactor. Financial logic (`lib/finance/**`) MUST have unit tests covering the
money rules in Principle I.

**Vitest** is the runner, set up across `apps/api`, `apps/web`, and `packages/*` (ratified with
specs/001, completed during the monorepo migration). `TODO(TEST_RUNNER)` is closed.

Rationale: correctness in money math cannot be verified by eye. TDD makes the intended
behavior executable and prevents regressions in the most consequential code.

### V. Spec-Driven Development & Living Memory (NON-NEGOTIABLE)

Features MUST be built through the Spec Kit lifecycle, orchestrated by the `/sdd` skill:
constitution → specify → clarify → plan → checklist → tasks → analyze → implement. There is
NO implementation without an approved spec → plan → tasks chain.

On ANY relevant change — new dependency, new convention, schema/data-model change, new env
var, new command, routing/auth change, or a new/amended principle — BOTH this constitution
AND `CLAUDE.md` MUST be updated in the SAME session. Stale documentation is a defect, not a
follow-up.

Rationale: the spec is the shared contract; skipping it produces code nobody agreed to.
The constitution and `CLAUDE.md` are the project's durable memory — if they drift from
reality, every future decision is made on false information.

### VI. Backend DDD + CQRS Architecture (one table = one domain, 41 tables)

**One table, one domain, one adapter.** Every table in `apps/api/prisma/schema.prisma` MUST own
exactly one folder `src/domains/<table>/` (kebab-case, matching its `@@map`), and exactly one Prisma
adapter may query that table. No adapter, handler or controller may read or write a table owned by
another domain: it goes through that domain's port. A folder that owns no table is allowed only when
it owns no data either (`import`, `health`). A filter over one table by data that lives in another
(e.g. movements by a custom field's value, specs/036) reaches the first table's adapter as a set of
ids resolved through the second table's port — never as a relation filter or a join.

This does NOT dissolve aggregates. A table whose rows exist only inside another aggregate
(`card-account`, `card-limit`, `account-credit-limit`, `billing-settings`, `installment-payment`,
`savings-entry`) owns its
table and its row shape, never the rules over it — writes still travel through the aggregate root
that validates them, and such a domain has only `domain/` + `infrastructure/` layers. Cross-table
atomicity stays a single `prisma.$transaction(...)` opened by the handler, with each owner exposing a
`*WithTx` method. To keep the module graph acyclic, a table exposes a LEAF `<table>.data.module.ts`
(its port→adapter binding, importing no other domain) and, when it has commands/queries/HTTP, a
`<table>.module.ts` that imports the leaves it reads — orchestration depends on leaves, never the
reverse.

Once a backend domain (`apps/api/src/domains/<domain>/`) is migrated under
specs/009-ddd-cqrs-architecture, it MUST use four internal layers — **domain** (aggregates that
own their invariants/lifecycle; State objects for multi-stage lifecycles; Strategy objects for
decisions that vary by a growing set of categories; domain events; repository ports; domain
errors), **application** (Command/Query separation — one command+handler pair per mutation, one
query+handler pair per read, every handler extending the shared `BaseCommandHandler`/
`BaseQueryHandler` Template Method built on `@nestjs/cqrs`), **infrastructure** (Prisma repository
Adapters implementing the domain's ports — the ONLY files in the domain allowed to import
`@prisma/client`), **presentation** (a thin Facade controller: request → command/query →
response, plus Zod validation of body/query AND path params). Domain events publish via
`@nestjs/cqrs`'s `EventBus` and are dispatched **synchronously by default** (a failing listener
surfaces as part of the same request; async is opt-in per listener, only when a reaction can
genuinely wait). A business action that inherently spans more than one aggregate in one atomic
step MAY use a single `prisma.$transaction(...)` across the involved ports' `saveWithTx` — this is
a documented pragmatic exception, not a violation of aggregate boundaries. Singleton, Abstract
Factory, Prototype, Proxy, and Composite are explicitly NOT hand-implemented (Nest's DI, existing
Guards, and this app's flat non-recursive data already cover their roles).

Migration proceeded one domain at a time (`bank-account` is the reference implementation) and is
**complete**: every table-domain uses at least `domain/` + `infrastructure/`, with `application/`
and `presentation/` added wherever the domain has its own commands/queries or HTTP surface of its
own (a table owned only inside another aggregate's rules, or a mechanism deliberately invisible
over HTTP such as `idempotency-record`, legitimately stops short of all four) — so the flat
`module/controller/service/repository` skeleton described in the Architecture norms below is
historical and MUST NOT be used for new code. Cross-cutting concerns around a dispatch (logging,
timing) are Decorators — NestJS interceptors registered globally (`infra/cqrs/
handler-logging.interceptor.ts`), never a `Logger` call inside a handler. Tests for each domain
live in `apps/api/test/{unit,integration,e2e}/`, mirroring
`src/domains/<domain>/<layer>/` — the unit tier MUST run with zero database connections
(reinforces Principle IV).

Rationale: business rules scattered across a service file that also talks to the database are
easy to bypass from another code path; concentrating them in an aggregate makes them structurally
impossible to skip and independently unit-testable. CQRS keeps read-shaping changes from ever
risking write-side correctness. Full pattern-to-problem rationale (FR-005–FR-014) and the
`accounts` reference tree: `docs/{english,spanish}/ARCHITECTURE.md` §12a;
`specs/009-ddd-cqrs-architecture/spec.md`.

### VII. Idempotencia de escrituras (NON-NEGOTIABLE)

Toda operación de escritura expuesta por HTTP MUST ser segura ante reintento. Se satisface de una
de tres formas, declaradas explícitamente en el plan de cada feature:

- (a) máquina de estados con transición terminal que rechaza el replay;
- (b) llave natural con constraint único en Postgres;
- (c) identidad de request provista por el cliente, con constraint único y respuesta idéntica al
  primer resultado.

Un contador incrementado con `+= 1`, un `createMany` sin llave, o un timestamp re-estampado sin
guarda NO satisfacen ninguna de las tres.

Las escrituras que mueven saldo, cupo o cantidad de cuotas MUST usar (b) o (c); (a) sola no alcanza
cuando el efecto es un delta y no un estado absoluto.

Rationale: en una app de finanzas un timeout de red reintentado no puede cobrar dos veces.

### VIII. Identificadores (NON-NEGOTIABLE)

Existe UN formato de identificador de fila para todo el esquema, declarado en la constitución y
uniforme en las 41 tablas: **UUID v7** (ratificado por specs/016 — ordenable por tiempo, mejora
localidad de índice en Postgres, estándar RFC 9562). Está prohibido que dos formatos convivan en la
misma columna.

El formato MUST ser validable estructuralmente, y todo parámetro de ruta o campo del cuerpo que
lleve un identificador de fila MUST validarse contra ese formato en el borde, antes de alcanzar un
command o query — un UUID bien formado de otra versión (ej. v4) también se rechaza, no solo un
string arbitrario.

Los identificadores nunca se reutilizan.

Los identificadores de negocio (código de institución, CBU, referencias externas, llaves de
catálogo del tipo `RUT-`/`PSP-`/`AGF-`) son columnas propias con su validación; no son la PK.
Re-llavearlos exige retiro explícito de la llave vieja (`docs/CATALOGO_REGIONAL.md` reglas 6 y 7).

Un identificador no es autorización: el ownership se valida igual en cada entrada, sea el
identificador adivinable o no.

## Technology & Operational Constraints

- **Scope is data, not code (MVP — `docs/MVP.md`):** the first iteration ships **Chile only**, with
  **three currencies (CLP, USD and CLF — the ISO 4217 code for the UF)**, and **investments last**.
  Narrowing the product MUST be done by shrinking the SEEDED CATALOGUE, never by deleting the
  capability: the multi-country model (FK `Country`, `?country=` filter, per-market account-number
  formats, `InstitutionKind.PAYMENT_PROVIDER`) stays with its tests. Three consequences that are
  themselves enforceable: (a) **a seed that stops CREATING a row has not removed it** — a seed that
  defines a catalogue MUST also retire the complement, or an already-seeded database keeps the wider
  scope; (b) **research that leaves the code is written down before it is deleted**
  (`docs/CATALOGO_REGIONAL.md`), so re-expanding is copy-back, not re-research; (c) the **UF is a unit
  of account, not a spendable currency** — a UF amount is stored and shown in UF, and its account gets
  NO per-account approximate CLP hint. Since specs/030 there IS a source for the value (the daily
  `exchange-rate` table, `CLF`), so the ONE place a UF amount is converted is the net worth's single
  estimated total ("≈ todo en CLP (estimado)", always labelled an estimate and dated with the value it
  used); the UF is never offered as a payment or transfer suggestion, and nothing converted is ever
  persisted without the person's confirmation.
- **Target architecture (ratified — specs/001, extended by specs/031):** a **pnpm + Turborepo
  monorepo** with three separately deployable apps and shared packages (the third app and the
  `ui`/`client`/`i18n` packages are described after this list):
  - `apps/api` — **NestJS** backend, **Prisma 7 / PostgreSQL** (sole DB owner, connected via the
    **`@prisma/adapter-pg` driver adapter** + `prisma.config.ts` — Prisma 7 no longer accepts a
    `datasource.url` in `schema.prisma`), domain-first modules; auth issues **JWT access+refresh
    tokens in httpOnly cookies**.
  - `apps/web` — **Vite + React 19 SPA**, domain-first features, consumes the API over HTTP only;
    **owns the es/en i18n catalogs** (the API returns data + language-agnostic error codes).
  - `apps/landing` — the **public site** (`mifik.cl`): **Astro**, static output, pages per language
    (`/es/…`, `/en/…`) with full HTML and per-page metadata. No React runs on page load; the access
    panel (React) is imported only when opened, signs in against the API and sends the person to the
    app with a return PATH (never a token in the URL). `apps/web` is then the signed-in app only
    (`app.mifik.cl`, `noindex`), redirecting every signed-out visit to the public site's panel.
  - `packages/*` — shared **contracts** (zod schemas + types), **money** (`decimal.js`),
    config, and the source-only **`ui`** (design system), **`client`** (API client, WebAuthn, auth
    calls, `safeReturnPath`), **`i18n`** (shared catalogs) and **`help`** (the usage guide: Markdown
    pages + screenshots + their one renderer, spec 043). One-way deps: apps → packages;
    `api ↛ web`; `landing ↛ web/api`; `web ↛ landing`.
  - **Testing:** **Vitest** across apps and packages.
- **Architecture norms (NON-NEGOTIABLE, enforced):**
  - **Domain-first:** both apps organize code under `src/domains/<domain>/`; the backend follows the
    `module → controller → service → repository` skeleton (the repository is the only Prisma touchpoint
    and always scopes by `userId`). New domains mirror this skeleton.
  - **One source of truth for shapes:** request/response models are zod schemas in
    `@finance/contracts` (flat interfaces via `@finance/contracts/models`); money math lives in
    `@finance/money`. The Prisma schema (`apps/api/prisma`) is the only persistence model.
  - **One-way dependencies:** `apps → packages`; `packages ↛ apps`; `api ↛ web`. Enforced by
    `pnpm check:boundaries` (the frontend must not import backend internals or any DB client).
  - **Validation with zod** (`ZodValidationPipe`), not class-validator.
  - **Unbounded list growth (paginated reads):** a list endpoint whose rows grow without limit
    (`transaction` today) MUST offer **keyset pagination** — a `cursor` over a _total_
    sort key (`(occurredAt, id)`, never a bare timestamp) plus `limit`, returning
    `{ items, nextCursor }`. Offset pagination is NOT used: rows are inserted and deleted while
    the user scrolls, which makes offsets skip and repeat records. El cursor MUST llevar un MAC
    sobre su payload y un identificador de versión. Un cursor cuyo MAC no valida se rechaza con
    `INVALID_CURSOR`. "Opaco" significa autenticado por el servidor, no codificado en base64.
    Un cursor rechazado nunca se trata en silencio como "empezar de nuevo" — eso convierte a un
    cliente que pagina en un bucle infinito. **Aggregates over a paginated set (counts, sums,
    distinct values) MUST be computed in the database and served separately** (e.g.
    `GET /transactions/summary`), never folded from the rows a client happens to have loaded:
    a KPI derived from page one is a wrong number, not an approximation.
  - **Breakpoint stages (web):** the responsive scale is Tailwind's DEFAULT one, with a fixed meaning
    per step: base = phone, `sm` (640) = end of phone/start of tablet, `md` (768) = tablet, `lg` (1024)
    = tablet, `xl` (1280) = widest tablet, `2xl` (1536) = desktop.
    Custom screens, arbitrary `min-[NNNpx]:` classes and inline `(min-width: NNNpx)` strings are NOT
    used; `@finance/ui`'s `breakpoints.ts` (moved from `apps/web`, specs/031) documents the stages and is the single source the JS media queries
    derive from (`minWidth(name)`), so a view's CSS and its structural JS always switch at the same
    width. Rationale: the gap between a CSS breakpoint and a differing JS one is a state nobody
    designed — a shipped instance hid a desktop aside and its mobile tab at once, making the content
    unreachable.
  - **Container width, not viewport, when a sibling moves (web):** if the space a component gets can
    change without the viewport changing (the collapsible sidebar), the layout decision MUST read the
    element's own measured width (`shared/lib/useElementWidth.ts`) rather than a breakpoint. A media
    query cannot distinguish "1024px with the sidebar collapsed" from "1024px with it expanded", so a
    breakpoint-only rule necessarily gets one of the two wrong.
  - **One overlay family (web):** every dialog is built from `@finance/ui`'s `src/shared/ui/overlay/` (moved from `apps/web`, specs/031; the public site's native phone-menu `<dialog>` is the one recorded exception) and
    MUST NOT hand-roll its own frame. `ResponsiveSurface` is the default (full-screen `Window` below
    420px, centered `Modal` above; the choice is a media query, so only one structure is mounted);
    `ConfirmModal` is **always** a modal — an alert interrupts, may stack on top of another surface,
    and turning it into a full screen would hide the very thing being asked about. A modal's backdrop
    blurs as well as darkens. Header (`leading`/title/`headerAside`/close), single scrolling body and
    pinned footer come from `SurfaceChrome`, so those land in the same place in every context;
    opinionated variants (`FormSurface`'s `create`/`edit` modes) are composed ON TOP of the chrome,
    never added as flags inside it. A route that becomes a full-screen screen on a phone uses
    `WindowScreen`. When a form's submit lives in the surface footer, they are wired with
    `formId` + `form="<id>"` — one form, one action bar. Where a width has room to show a record
    beside its list (the desktop cards aside), the detail is shown **inline** instead of in an
    overlay, and the same content component is reused across the inline/drawer/window forms — the
    same information MUST NOT be rendered twice at once.
  - **A payment instrument holds no money of its own:** money lives in an ACCOUNT; a card is a
    channel onto its account's funds (DEBIT/PREPAID) or credit line (CREDIT). A card row MUST NOT
    carry a balance column of its own. A prepaid product is therefore an account type
    (`AccountType.PREPAID`) whose cards all share the account's single balance, funded by an
    ordinary transfer or income — never by a dedicated card top-up endpoint, which would be a second
    way to record the same fact.
  - **A prepaid account never goes negative:** every outflow — an expense with a card, an expense
    without one, or a transfer's outgoing leg — MUST be rejected with `PREPAID_INSUFFICIENT_BALANCE`
    when it exceeds the balance, and its initial balance MUST NOT be negative
    (`INVALID_INITIAL_BALANCE`). The rule belongs to the account TYPE, so it is enforced once in the
    pure policies (`MovementPolicy`/`TransferPolicy`), never per channel; an edit is checked against
    the balance BEFORE its own previous charge.
  - **Name the product, not the sales pitch:** `AccountType.CREDIT_CARD` is the revolving-debt
    account a credit card lives on. The "línea de crédito" a bank grants on a current account is a
    different thing — an OVERDRAFT — and it MUST be modelled as `BankAccount.overdraftLimit`, a floor
    the cash balance may reach, never as an account type: it has no card, no statement and no
    movements of its own. Only cash-holding types (CHECKING/SIGHT) may be granted one
    (`OVERDRAFT_NOT_ALLOWED`), and the floor is enforced ONLY when a line is configured
    (`OVERDRAFT_LIMIT_EXCEEDED`) — with none declared the app has no basis to refuse a movement that
    really happened.
  - **A credit card is its own account, not an add-on:** a credit card MUST live on a `CREDIT_LINE`
    account, never on a CHECKING/SIGHT/SAVINGS one. Banks sell them bundled as a "plan", but a
    purchase on the card doesn't take money out of the deposit account: it opens revolving debt with
    its own statement, cycle and minimum payment. Consequently only a `CREDIT_LINE` account carries a
    credit pool and billing settings (`CREDIT_SETTINGS_NOT_ALLOWED` otherwise), and a type change MUST
    be refused when it would strand cards already issued on the account. Cash accounts hold cash and
    are spent with DEBIT cards — including SAVINGS, whose debit card exists to withdraw at an ATM.
  - **Which card kinds an account carries is one matrix:** the account-type ↔ card-kind
    compatibility lives in a single table in `@finance/contracts` (`ALLOWED_CARD_KINDS`), from which
    `isCardableAccountType` derives and which BOTH the API aggregate and the web forms read — never
    as scattered conditionals. An account carrying no cards at all answers
    `ACCOUNT_CANNOT_HAVE_CARD`; one carrying cards but not that kind answers
    `CARD_KIND_NOT_ALLOWED_FOR_ACCOUNT`.
  - **A financial product is not a setting:** an account's `type` MUST NOT be convertible to or from
    `PREPAID` (`ACCOUNT_TYPE_CHANGE_NOT_ALLOWED`). Correcting a mistyped account means deleting and
    recreating it, not migrating cards, a credit pool and billing periods across products.
  - **Cash is not optional:** the notes in a wallet exist whether or not an app models them, so every
    user is created WITH a cash account and can never be left without one
    (`CASH_ACCOUNT_REQUIRED`) — a second cash account may still be deleted, since the guarantee is
    that one remains, not that the type is untouchable. An action the API refuses MUST NOT be offered
    by the UI: the rule lives in the contract (`isDeletableAccount`) and both read it.
  - **The app records charges, it never computes them:** interest on a revolved balance, an annual
    fee or insurance are charges the ISSUER applies to the credit account itself. They MUST be
    recordable (`Transaction.financeCharge`: EXPENSE, no card, feeds the pool) precisely so this
    domain never has to model interest rates — a carried-over balance that cannot be squared with the
    bank's own statement is worse than one the user copies from it.
  - **A limit has two ends:** an account is bounded below by its overdraft line and above by its
    balance ceiling (`balanceCeiling` — CuentaRUT, prepaid accounts under their regulatory cap). Both
    are enforced ONLY when declared, for the same reason: without a declared bound the app has no
    basis to refuse a movement that really happened.
  - **Net worth counts what is owed:** it subtracts the used credit pool and the unsettled debts. It
    MUST NOT also add installment plans bought with a card — those already exist as movements on
    their credit account, and counting them twice is the same double-counting the cash rule fixed.
  - **Cash moves once, when it actually moves:** a movement's COST and its effect on the account's
    cash balance are different questions. A purchase charged to a credit line (any movement on a
    `CREDIT_LINE` account, or one made with a CREDIT-kind card on any account) MUST NOT move
    `currentBalance` — it raises `creditUsed`, and the cash leaves once, later, when the statement is
    paid. That payment is a real EXPENSE movement, so IT is what moves the paying account's balance
    (which need not be the account carrying the card). The rule lives in one place per side
    (`transaction/domain/balance-delta.ts`'s `cashDelta` in the API, `drawsOnCredit`/`balanceAfter` on
    the web) and every write path — create, edit, delete, statement payment, payment correction,
    statement sync — MUST agree with it; a balance the user cannot reconcile by hand is a defect.
  - **A market's rules are data about that market:** how an account is identified varies by country
    (Chile: free text with no check digit; Argentina: a 22-digit CBU/CVU plus an alias), so the format
    lives in one table keyed by country and is applied PERMISSIVELY: a country whose format the app
    doesn't know accepts any number, and only formats with a real, verifiable rule are validated —
    the same standard the identifier types follow. An entity that holds payment accounts without
    being a bank (PSP in Argentina, SEDPE in Colombia, EEDE in Peru, EMPE in Paraguay) is ONE kind,
    `PAYMENT_PROVIDER`: four regulatory names for the same role, and the app models the role.
    A format rule MUST be enforced on the API (the aggregate), not only in the form: a validation that
    shows an error and saves anyway is worse than no validation, because it teaches the user the
    message is noise.
  - **The user recognises the brand, the regulator registers the entity:** an institution's
    user-facing `name` is its COMMERCIAL name (Copec Pay, Tenpo, BancoEstado) and its registered
    entity lives in `legalName`; pickers label with the former and MUST search both plus `brands`,
    because a person looks for what is printed on their card. An institution that sells only to
    companies stays in the catalogue (the regulator lists it, and history may point at it) but is
    flagged `retailFacing: false` and hidden from the pickers — never deleted.
  - **A catalogue is data, never an inference from classification:** which account products an
    institution offers lives in its own seeded table (`institution-account-type`, flagship first via
    `isPrimary`) and MUST NOT be derived at runtime from `kind` or `category`, which classify what
    the entity IS (regulation) rather than what it SELLS — a non-bank issuer may launch a checking
    account, a foreign branch may sell only one product. Such a catalogue is ALWAYS behind reality,
    so it MUST be applied permissively: an institution with no catalogued products is offered for
    every account type, the filter narrows the picker instead of rejecting a write, and an
    institution already saved on an account stays selectable even once it stops offering that
    product. A relation that carries attributes of its own is a join TABLE, not a scalar list.
    Its corollary: **an empty picker is a catalogue hole until proven otherwise.** Permissiveness
    only rescues an institution with NO rows — one that declares other products is correctly
    filtered out, so a product no institution offers yields an empty list that looks like a broken
    filter. Every account type MUST have at least one institution offering it, and the entity that
    offers it is the one the USER would name: a bank's fund-manager subsidiary is a product on the
    bank's own row, while a standalone manager (`FUND_MANAGER`) is its own. Two legal entities
    sharing a brand stay two rows — the product filter, not deduplication, keeps the picker clean.
  - **A transfer is not income nor expense:** money moved between two of the user's own accounts MUST
    be excluded from every income/expense aggregate. Representing it as ordinary rows (two
    `Transaction` rows sharing `transferGroupId`) means no sum excludes it on its own, so the
    exclusion lives in ONE named predicate — `EXCLUDE_TRANSFERS` (API) / `excludeTransfers` (web) —
    that EVERY such aggregate applies, including any new one. The list and the movement count do not
    exclude them: each account must see its own leg. A transfer never carries a card, never touches a
    credit pool or a billing period, and never lands in a `CREDIT_LINE` account.
  - **A paired write is one transaction:** a record that only exists as a pair MUST be created,
    edited and deleted as a unit, inside a single `prisma.$transaction` that also applies every
    affected account's balance delta, and MUST NOT be editable one side at a time
    (`409 TRANSFER_EDIT_AS_PAIR`); deleting from either side deletes the pair.
  - **Uploaded files are validated, not trusted:** a file accepted from a client MUST be checked by
    the API — declared content type against an allow-list, the file's real **magic bytes** against
    that declared type, and a size cap enforced by the upload interceptor with in-memory (never
    on-disk) storage — before anything is written and after the owning record's ownership is
    verified. Ownership failures answer 404, never 403. Las claves de object storage MUST ser
    opacas y no derivarse de ningún identificador de usuario ni de recurso. Una clave que viaja
    dentro de una URL prefirmada llega a la barra de direcciones, al header `Referer` y a cachés
    intermedias, y por lo tanto es superficie pública.
  - **External storage is a port, and its absence is inert:** bytes stored outside the database are
    reached through a domain port (`ObjectStoragePort`), its client confined to `infrastructure/`,
    so the unit tier stays network-free. Missing configuration MUST leave the feature inert
    (`isConfigured() === false`, `503 ATTACHMENTS_UNAVAILABLE`), never break boot or any other
    feature. Removing the remote object happens AFTER the database transaction — a network call must
    not hold one open — and a failed removal is logged with its key rather than rolled back.
  - **A derived figure is declared unknown, not approximated (web):** a client-side financial figure
    that cannot be computed correctly from what is loaded (balance after a movement, when a date
    filter or a mixed-account list hides the rows it depends on) MUST read as an explicit unknown
    (an em dash) or be hidden — never as an unlabelled estimate — and the gap catalogued in
    `docs/PENDING.md`. Keeping the labelled row with "—" is preferred where the design shows it:
    it tells the user the figure exists and is not available, instead of silently missing.
  - **Persistence naming:** Prisma **model** names are PascalCase; the physical **DB table** name MUST
    be **kebab-case via `@@map`** (e.g. `BankAccount` → `bank-account`, `CardAccount` → `card-account`,
    `WalletItemDashboard` → `wallet-item-dashboard`). Every model carries an `@@map`. No unused/legacy
    tables: auth is JWT email+password only (no NextAuth `Account`/`Session`/`VerificationToken`).
- **Business domains (current — 11):** backend `apps/api/src/domains/*`: `reference` (global read-only
  countries + financial institutions [banks + non-bank card issuers via `FinancialInstitution.kind`] +
  currencies — ISO 3166-1 + ISO 4217; `BankAccount.institutionId` FK), `auth`, `accounts`
  (incl. `cards` + a per-day `balanceSeries`/`balanceChangePct`), `transactions`, `installments`,
  `debts`, `recurring` (recurring expenses — subscriptions/rent/periodic payments; next-due computed
  from anchor + frequency × interval), `savings`, `investments`, `import`, `wallet` (user-curated set
  of pinned cards/accounts shown on the dashboard, manually ordered). The dashboard (Panel) is a
  frontend-only aggregation over these domains. New domains mirror the module skeleton.
- **Approved frontend libraries:** charts via **Recharts**; toasts via **sonner**; drag-and-drop via
  **@dnd-kit** (`core`/`sortable`/`utilities`); typography **Geist** (`@fontsource-variable/geist`).
  Design tokens include the **clay `--accent`** channel (HSL, dark/light). The public site
  (`apps/landing`, specs/031) is built with **Astro** + `@astrojs/react` (render at build only) +
  `@astrojs/sitemap`; dev-only `@astrojs/check` and `@resvg/resvg-js`. The API compresses its
  responses with **`compression`** (Express middleware, 2026-10-09). The app reports browser errors
  with **`@sentry/react`** (loaded on demand, inert without `VITE_SENTRY_DSN`; no user, cookies,
  headers, bodies, query strings, replay or tracing) and uploads its source maps with dev-only
  **`@sentry/vite-plugin`** (2026-11-02; Sentry is a declared data processor). The server's logs go to
  **Better Stack** through a **Vector** container (`deploy/vector.yaml`, read-only Docker log files,
  inert without its Parameter Store destination); log lines and error reports carry one bounded line
  per error, never the query string or a library's dump of its arguments. Adding a new runtime
  dependency is a Principle V change (record it here and in `CLAUDE.md` the same session).
- **Migration status:** the specs/001 monorepo migration has **merged to `main`** (PR #1); the legacy
  single Next.js app is removed. (Principle II was rewritten to the NestJS/CQRS mechanism in 2.0.0.
  **Principle III still uses legacy Next.js phrasing** — `messages/{es,en}.json` and
  `@/i18n/navigation` — where the real catalogs are `apps/web/src/i18n/{es,en}.json` and routing is
  react-router v8 with no locale prefix; intent is unchanged and parity is enforced by
  `src/i18n/parity.test.ts`. Pending its own amendment.)
- **Runtime:** Node **24** LTS (images, CI and deploy workflows on the same major; Astro needs
  ≥ 22.23.4). A Node major is raised by hand, LTS lines only.
- **Environment:** per `.env.example` — `DATABASE_URL`, JWT secrets, `CORS_ORIGIN` (api; a
  comma-separated list: the public site and the app) and optional `PASSKEY_RP_ID`, `VITE_API_URL`
  and `VITE_LANDING_URL` (web), `PUBLIC_API_URL`/`PUBLIC_APP_URL`/`PUBLIC_SITE_URL` (landing); optional `GOOGLE_CLIENT_*`, `ALPHA_VANTAGE_API_KEY`. Secrets MUST NOT be
  committed; `.env` stays out of version control.
- **Major stack changes** (framework, ORM, auth strategy, package manager, monorepo tooling) are
  governance amendments and require a version bump here plus a `CLAUDE.md` update.

## Development Workflow & Quality Gates

- **SDD review gates:** the spec is reviewed and approved before planning; the plan is
  reviewed and approved before tasks; `/speckit-analyze` runs and its findings are resolved
  before `/speckit-implement`.
- **Definition of done:** `pnpm check:boundaries`, `pnpm typecheck`, `pnpm test`, and `pnpm build`
  MUST pass; money/finance logic in `packages/money` is covered by tests.
- **Local hooks (Husky):** `.husky/` enforces on every machine what CI and these conventions
  already require — commits never land on `main`, messages follow Conventional Commits, a
  `schema.prisma` change carries its migration, and `main` only receives commits already on `dev`.
  `--no-verify` exists for emergencies; CI remains the authority.
- **Ambiguity:** when scope, a tech choice, or acceptance criteria are unknown, STOP and ask
  the user — do not guess. (Enforced by the `/sdd` orchestrator.)
- **Memory sync:** every cycle ends by reconciling this constitution and `CLAUDE.md` with what
  actually changed.
- **No silent placeholders:** a feature MAY ship a visually-complete but non-functional section, or a
  preference wired into only some applicable call sites — but it MUST be catalogued in
  **`docs/PENDING.md`** (project-wide, not per-feature) with what looks real but isn't, and what
  "real" would require. Convincing-looking no-ops that aren't documented are a defect, not a shortcut.

## Governance

This constitution supersedes ad-hoc practices. When a principle and a convenience conflict,
the principle wins, or the principle is formally amended — not silently ignored.

- **Amendment (pragmatic):** a single maintainer MAY amend this document by (a) editing the
  relevant section, (b) documenting the change in the Sync Impact Report, and (c) bumping the
  version. No multi-party approval ceremony is required, but the change MUST be recorded.
- **Versioning (semver):** MAJOR = backward-incompatible principle removal/redefinition;
  MINOR = new principle/section or materially expanded guidance; PATCH = clarifications and
  wording.
- **Compliance:** complexity MUST be justified against the principles. `CLAUDE.md` is the
  runtime guidance file and MUST be kept in sync with this constitution (Principle V).
- **Known gap — API versioning (deliberately unresolved, 2026-09-02):** this document has NO clause
  governing HTTP API versioning, deprecation, or contract breaking changes. The `/api/v1` prefix is
  a naming convention with nothing behind it: no policy says what may change inside `v1`, what forces
  a `v2`, or how long an old shape is served. It is not urgent — the API has **zero external
  consumers** (one SPA at a single CORS origin, no published OpenAPI, no mobile client) — but it is
  recorded here so it is a decision that was postponed, not one that was never noticed. Amending
  Principle VIII or any contract shape while consumers exist WILL require this clause first.

**Version**: 2.15.4 | **Ratified**: 2026-06-14 | **Last Amended**: 2027-01-01
