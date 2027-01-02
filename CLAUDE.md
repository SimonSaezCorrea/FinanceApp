# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Canonical reference

**`docs/MVP.md` defines the scope of the first iteration** (Chile only; three currencies CLP/USD/CLF;
investments last) — read it before adding a country, a currency or anything the MVP deliberately
deferred. `docs/CATALOGO_REGIONAL.md` preserves the multi-country catalogue research that left the
seed with it (Argentine institutions, CBU/CVU/alias rules, identifier types per country, the 168-code
currency list) so expanding again is copy-back, not re-research.

`docs/{english,spanish}/APP_CONTEXT_AND_HISTORY.md` documents the product vision, data model, and business rules
(written for the original Next.js app — predates the monorepo migration; treat its stack/routing
details as historical, the domain/business rules still apply). `docs/english/ARCHITECTURE.md`
(+ `docs/spanish/`) and `specs/001-api-frontend-monorepo/` are authoritative for the current
monorepo structure. `docs/{english,spanish}/BANKING_LOGIC.md` is a narrative deep-dive on the
accounts/cards/credit-pool/transactions domain rules (account types, the primary-card-mirrors-account
credit model, multi-currency pools, transaction validation, error codes) — read it before making
changes in that area instead of reverse-engineering the rules from code. Code is the source of truth.

## Commands

Package manager is **pnpm**; the monorepo is orchestrated by **Turborepo** (root scripts delegate to `turbo`).

- `pnpm install` — install all workspaces (`apps/*`, `packages/*`)
- `pnpm dev` — run all apps (`turbo run dev`: api :3001, web :5173, landing :4321); or one: `pnpm --filter @finance/api dev` / `@finance/web` / `@finance/landing`
- `pnpm --filter @finance/landing build` then `pnpm --filter @finance/landing test:build` — build the public site and check its static output (metadata, hreflang, sitemap, no React on arrival); `typecheck` there is `astro check`
- `pnpm build` — build everything (`turbo run build`); per app: `pnpm --filter @finance/web build`
- `pnpm test` — Vitest across all workspaces; one: `pnpm --filter @finance/api test`
- `pnpm test:integration:local [vitest args]` — the API's integration + e2e tiers against a DISPOSABLE Postgres (`docker-compose.test.yml`: port 5433, tmpfs, project `fik-test`), same steps as CI's api job (build the API's packages, `migrate deploy`, migration drift check, catalogue seed, tests), torn down at the end; the dev DB is never touched (`scripts/test-integration-local.sh`). Args replace the default paths, e.g. `pnpm test:integration:local test/e2e/domains/debt`. Requires Docker; secrets come from `apps/api/.env`
- `pnpm typecheck` — `tsc --noEmit` per package
- **Git hooks (Husky, installed by `pnpm install`'s `prepare`)**: `pre-commit` refuses a commit on `main`, a staged real `.env` (only `.env.example`), and `apps/api/prisma/schema.prisma` without a staged `migrations/` change, then runs `lint-staged` (`.lintstagedrc.json`: Prettier `--write` on staged files) and `check:boundaries`; `commit-msg` requires Conventional Commits (`feat|fix|docs|test|ci|chore|perf|refactor|style|build|revert`, optional scope, header ≤ 120; `Merge`/`Revert`/`fixup!` pass); `pre-push` refuses pushing to `main` a commit not already on `origin/dev` (or on the `dev` being pushed with it), then runs `turbo run lint typecheck --affected` against the upstream (no tests — CI runs them). Hook files are LF (`.gitattributes`). Bypass: `--no-verify`.
- `pnpm help:shots [section…]` — retake the usage guide's screenshots (spec 043) from the app running locally with the DEMO data only (never a database with real people's data); see the guide's bullet below
- `pnpm check:boundaries` — enforce import boundaries (`scripts/check-boundaries.mjs`)
- **Security audits** (2026-11-09): the `security-audit` skill is `cloudflare/security-audit-skill` vendored byte-for-byte in `.claude/skills/security-audit/` (pinned commit in its `SOURCE`; excluded from Prettier). Its reports go to `.security/run-<N>/`, **ignored by Git** because the repo is public and a report can describe an unfixed vulnerability; publish only after the fix is deployed (or through a private GitHub Security Advisory). Its validators refuse to run on Windows (no no-follow file protection): run them in `node:22-slim` with `--network none --read-only`
- CI (`.github/workflows/ci.yml`) also gates on `pnpm format:check`, `turbo run lint` and **`pnpm audit --audit-level=high`** — advisories are fixed with `pnpm.overrides` in the root `package.json` (today: `postcss`, `brace-expansion`, `fast-uri` [^3.1.9], `find-my-way`, `deepmerge-ts`, `moment` [via `date-holidays`], `vite` [GHSA-587h-7wmj-h5pm, also reaches the API through `unplugin-swc>unplugin`], `exceljs>uuid` [the node build; the browser one ships its own bundled copy and only calls `v4`], `multer` [GHSA-q7qp-rjg7-q26m], `body-parser` [GHSA-27r3-jxmh-p828], `undici` [GHSA-xjj6-f33q-929c, via astro>unifont], `qs` [GHSA-6pq8-jhm2-2vcw], `postcss-selector-parser@6` → `^6.1.5` and `glob@13` → `^14.0.2` [GHSA-3g3m-2fjr-6pw4, via @sentry/bundler-plugins], 2026-11-07; `minimatch@10` → `^11.0.1` [GHSA-g3hv-75wg-m249, via eslint/typescript-eslint/@nestjs/cli, dev only; 3.x/5.x copies are outside the affected range], 2026-11-08; 2026-12-11: `react-router` `^8.5.5` [GHSA-2rq8-3rm6-2w8f, GHSA-qhgm-jj2j-75wj], `cross-spawn` `^7.1.1` [critical GHSA-ghv9-86vm-4v8m + 2 high], `minimatch@10`/`@11` and `glob@13`/`@14` raised to `^11.0.8`/`^14.0.6`, `effect` `^3.22.1` [via prisma], `ws` `^8.23.0` [via jsdom], `unzipper` `^0.12.4`, `terser` `^5.51.3`, `css-what` `^8.1.0`; astro 7.5.1 needs Node ≥ 22.23.4; `vitest` is `^5.0.3` everywhere [@vitest/mocker GHSA-qxg6-89mg-rqv8, GHSA-xp26-3454-mjgp]; `zod` itself is `^4.6.6` in `api`/`contracts` [GHSA-mrhx-c7xc-m3w5]; 2026-12-20: `semver@6` `^6.3.2` and `semver@7` `^7.8.6` [GHSA-rfgr-cjwv-66j6, ReDoS]; 2026-12-27: `domutils` `^4.1.0` [GHSA-42h4-gpjh-8xhf, GHSA-67qx-9g9r-35qr, via astro>svgo], `parse5` `^8.1.1` [GHSA-wp8c-jm64-5g84, via jsdom], `es-toolkit` `^1.53.1` [GHSA-mc5p-3gj7-h877, via recharts], `mysql2` `^3.25.0` [GHSA-f763-mv98-7rv9, via prisma], `postcss-selector-parser@6` `^6.1.6`; 2027-01-01: `js-yaml` `^4.3.3` [GHSA-2xrw-5p2q-h55j, via date-holidays], `ws` `^8.23.4` [GHSA-8862-65x6-997w, GHSA-25qv-j4h4-x525, via jsdom]; also 2027-01-01: `glob@13`/`@14` → `^15.0.14` [GHSA-ph72-6qx5-m2gq, GHSA-w4g8-mp59-hhc3, via @sentry/bundler-plugins], `minimatch@10`/`@11` → `^11.0.25` [GHSA-69rp-mmxg-f33g, GHSA-x3pc-7mcg-p4r2, GHSA-p9q2-3w37-w9wr], `@isaacs/nonrecursive-glob-match` `^1.1.11`; and `.github/wrangler/package.json` has its OWN npm `overrides`: `ws` `^8.23.4` [GHSA-25qv-j4h4-x525, GHSA-w7p6-25gg-jppr], since miniflare pins an older one. The `glob@7` copy under `exceljs>archiver` [GHSA-c6wh-w8c3-cv3g] stays: the app bundles exceljs's browser build, which has neither archiver nor glob, and glob 14 would break archiver; its Dependabot alert is dismissed as not used) or, when a finding genuinely doesn't apply to this app, added to `pnpm.auditConfig.ignoreGhsas` with a reason — (**GHSA-rj75-hqrm-r3gf**, `postcss-selector-parser`, was ignored that way until 6.1.5 shipped the fix inside Tailwind 3's `^6.1.2` range; it is an override now). Left as they are (below `high`, no fix that fits): `deepmerge` [GHSA-gcqx-w48m-w2h4, low, no patched version; via `date-holidays-parser`, which merges its own static holiday data, and `@nestjs/cli`] (Dependabot alert dismissed as tolerable risk, 2026-11-08). CI runs a **`postgres:16-alpine` service** so `test:integration`/`test:e2e` hit a real DB (`prisma migrate deploy` before the tests, then `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`, which fails when `schema.prisma` changed without its migration); `DATABASE_URL` is declared in `turbo.json`'s `test` task `env` because Turborepo hides undeclared env vars from tasks
- **Schema changes are Prisma MIGRATIONS** (`apps/api/prisma/migrations/`, since 2026-10-10; `db push` and `pnpm db:push` are gone). Change `schema.prisma`, then `pnpm db:migrate` (`prisma migrate dev`): it writes a new `migrations/<timestamp>_<name>/migration.sql` and applies it locally — commit that SQL with the schema change, and edit it by hand when a change needs data moved (a rename is otherwise a drop + add). `20261010000000_init` is the baseline of the schema as it was; a database created earlier with `db push` is adopted with `pnpm --filter @finance/api exec prisma migrate resolve --applied 20261010000000_init` (only after `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma` says "No difference detected").
- `pnpm --filter @finance/api email:preview` — renders every account email (specs/032) in es/en with sample data into `<tmp>/fik-email-preview/` (+ `index.html` listing them) and prints the path; sends nothing, touches no database (`apps/api/scripts/email-preview.ts`, run with `tsx`)
- `pnpm db:seed` — seed in `apps/api` (the sole DB owner)
- `pnpm db:clone-prod [--target fik_prod_copy] [--keep-text] [--migrate]` — copies PRODUCTION into a separate LOCAL database of the `fik-db` container for testing (`scripts/db-clone-prod.mjs`, 2026-12-11): needs the tunnel open (`AWS_PROFILE=claude bash deploy/aws/db-tunnel.sh`), reads as `fik_readonly` (password from `PROD_READONLY_PASSWORD` or Parameter Store `/fik/admin/DATABASE_READONLY_PASSWORD`), pipes `pg_dump | pg_restore` inside the container (nothing on disk), copies secret/session tables EMPTY and anonymizes people (names, emails, RUTs → made-up valid ones, passwords → `demo1234`, second factors, account numbers, free text unless `--keep-text`) in one transaction, dropping the copy if anything fails. Never writes to production or to the `fik` dev database. Point the API at it with `DATABASE_URL=postgresql://postgres:fik_123_docker_local@localhost:5432/fik_prod_copy`.
- `pnpm db:reset` — **Docker-based full reset** (`scripts/db-reset.mjs`): tears down the Postgres container + volume (`docker-compose.yml`), recreates it, applies the migrations (`prisma migrate deploy`), then seeds. Wipes all data (dev only). Requires Docker.
- `pnpm --filter @finance/api db:deploy` — production schema + catalogue: `prisma migrate deploy` (applies the pending migrations, never generates one) then the seed, which loads ONLY the catalogue on any database that is not on this machine (or with `NODE_ENV=production`; against the production RDS it REQUIRES `NODE_ENV=production`: the API, `prisma.config.ts` — every Prisma CLI command, `migrate dev` included — and the seed refuse an `*.rds.amazonaws.com` URL otherwise, `infra/config/production-database.ts`) (country, currencies, institutions, categories, exchange rates) and never the demo user (`test@finance.local`, whose password is in the repo). Schema changes use `DIRECT_DATABASE_URL` when set (a pooler such as Neon's `-pooler` host must not run them), else `DATABASE_URL`. Behind proxies set `TRUST_PROXY_HOPS` (`infra/http/trust-proxy.ts`, a count, never `true`) so `req.ip` is the visitor. **The API is never indexed** (2026-10-25, after Search Console flagged a 401 from `api.mifik.cl/api/v1/auth/me`: the `mifik.cl` domain property covers the subdomain): `infra/http/no-index.ts`'s `useNoIndex` (in `main.ts`, Express-level so outside `api/v1`) answers `/robots.txt` with `User-agent: *` / `Disallow: /` and sets `X-Robots-Tag: noindex, nofollow` on every response, errors included. Both Dockerfiles use Node 24; Dependabot never proposes a Node major (decided by hand, LTS only).
- **Production deployment** (2026-10-10, guide: `docs/DEPLOY.md`): landing and app on **Cloudflare Pages** (`mifik.cl`, `app.mifik.cl`; `public/_headers` sets security headers), API + PostgreSQL 16 on **AWS Chile** (`sa-west-1`, since 2026-12-27; before, Ohio `us-east-2` — ≈ US$35/mes vs ≈ US$32; ~5 min of downtime, steps in `docs/MIGRACION_CHILE.md`; everything in Ohio was deleted the same day except this: the EventBridge → SNS `fik-alarms` path in Ohio STAYS, since SNS in Chile has no email): an EC2 `t4g.small` (Graviton/ARM) running `deploy/docker-compose.yml` — Caddy (Cloudflare Origin Certificate + Authenticated Origin Pulls, rewrites `X-Forwarded-For` from `CF-Connecting-IP`, hence `TRUST_PROXY_HOPS=1`) in front of the API — and RDS `db.t4g.micro` with no public access; the security group opens 443 to Cloudflare's ranges only (`deploy/aws/cloudflare-sg.sh`); no load balancer, no NAT, no SSH (Session Manager). **Branches: work on `dev` (CI runs, never deploys); merging into `main` is what publishes.** `.github/workflows/deploy.yml` (replaced `deploy-api.yml`, 2026-10-11) runs after CI passes on `main` and deploys ONLY what changed since the last successful deploy (its run-name carries the deployed SHA): API (`apps/api/`, `packages/{contracts,money,config}/`) = builds `apps/api/Dockerfile` for `linux/arm64`, pushes to ECR and runs `/opt/fik/deploy.sh <tag>` through SSM (GitHub OIDC, no stored AWS keys); app/landing (`apps/web/` or `apps/landing/`, any `packages/`) = built in Actions and uploaded with `wrangler pages deploy` to `fik-app`/`fik-landing` (Cloudflare's own Git builds are OFF; build-time `VITE_*`/`PUBLIC_*` live in the workflow); lockfile/root config/the workflow itself deploy all three; manual run takes `changed|all|api|web|landing`. Needs repo vars `AWS_DEPLOY_ROLE_ARN`, `AWS_REGION` (`sa-west-1`), `AWS_API_INSTANCE_ID`, `CLOUDFLARE_ACCOUNT_ID` and secret `CLOUDFLARE_API_TOKEN` (Pages:Edit). `deploy/` files are NOT deployed by it (copied to `/opt/fik` by hand/SSM). `deploy.sh` first runs `render-api-env.sh`, which writes `/opt/fik/api.env` from **Parameter Store**: every `/fik/prod/<NAME>` parameter (SecureString/String) becomes an API variable of that name, except `DATABASE_HOST`/`DATABASE_APP_PASSWORD`/`DATABASE_MIGRATE_PASSWORD`, which build the URLs (the master's password is `/fik/admin/DATABASE_ADMIN_PASSWORD`, which the server role explicitly DENIES — `AmazonSSMManagedInstanceCore` alone would let it read any parameter) — so adding an env var to production = create the parameter + deploy. Then it pulls, runs the `migrate` service (`prisma migrate deploy` + catalogue-only seed) and swaps the API with **zero downtime** (2026-10-11): starts the new container NEXT TO the old one (`docker compose up --scale api=N+1 --no-recreate`), waits for it to report healthy (compose healthcheck, `start_interval` 2 s), then stops the old one with SIGTERM and a 30 s grace (`main.ts` calls `app.enableShutdownHooks()`, so in-flight requests finish); if the new one never gets healthy it is removed and the old keeps serving. Caddy (`deploy/Caddyfile`) load-balances every container Docker's DNS lists for `api` (`dynamic a`, refreshed each second) and retries a refused connection on another for up to 10 s; its admin API is on (inside the container only) so `deploy.sh` reloads the Caddyfile without a restart. Measured: 1,322/1,322 health checks OK through Cloudflare during a deploy. Because migrations run BEFORE the swap, a migration must stay compatible with the previous code (expand now, contract in a later deploy), and an API contract change must accept old and new clients since the app deploys faster than the API. For ~1 min both containers run, so a cron that fires in that minute runs twice: exchange rates and the maintenance sweeps are idempotent; statement generation refuses a repeated period (`STATEMENT_PERIOD_OVERLAPS`) but two runs at the very same instant are not guarded, so avoid deploying at 00:00 Chile time. **DB users** (`deploy/aws/db-roles.sql`): `fik_app` = rows only (API + seed, `DATABASE_URL`), `fik_migrate` = owns the schema (migrations, `DIRECT_DATABASE_URL`, Prisma `sslcert=/certs/rds-ca.pem&sslaccept=strict` — Prisma reads only the first cert of the file, so it is the single sa-west-1 root), `fik_readonly` = SELECT only, every transaction read-only (day-to-day DBeaver; password in `/fik/admin/`), `fik_admin` = RDS master, never on the server. RDS is private again since 2026-11-04 (`PubliclyAccessible = false`; it was public 2026-10-11 → 11-04 for DBeaver): its security group allows 5432 only from `fik-api`, and a PC reaches it through a Session Manager port-forwarding tunnel via `fik-api` (`deploy/aws/db-tunnel.sh`, localhost:15432, needs the Session Manager plugin; `db-allow-my-ip.sh` is gone); backups 1 day (decision). **CloudWatch alarms** (2026-11-04, in Chile since 2026-12-27, forwarded by EventBridge to Ohio's SNS topic `fik-alarms` → `mifik.general@gmail.com`): EC2 system check → recover, instance check → reboot; RDS free storage < 2 GB, freeable memory < 100 MB (15 min), CPU > 80% (15 min), CPU credits < 20. **Logs to Better Stack** (2026-11-02): the compose service `logs` (Vector `0.64.0-alpine`, profile `logs`, 128 MB) reads Docker's json-file logs read-only (`tag: "{{.Name}}"` names each line's container) and ships `fik-api*`/`fik-caddy*`/`fik-migrate*` lines to Better Stack (`deploy/vector.yaml`, a TEMPLATE: Vector 0.60 reads no env vars in its config and a secret can't be a URL host, so `deploy/aws/render-logs-config.sh` — run by `deploy.sh` — writes `/opt/fik/logs/vector.yaml` with `/fik/logs/INGESTING_HOST` and the token file from `/fik/logs/SOURCE_TOKEN`; outside `/fik/prod/` so the API never gets the token; missing ⇒ collector stopped, nothing leaves the server). The API logs one JSON object per line in production (`main.ts`'s `ConsoleLogger({ json })`). What reaches a log or Sentry is bounded: `describe-error.ts` keeps ONE line ≤ 300 chars of any message (a Prisma validation error prints the query's arguments below it), the 5xx line drops the query string (`pathOnly`), Sentry gets `reportableError` (that line + the original frames) and never `http` breadcrumbs (IPinfo/Banco Central URLs), IPinfo's token goes in an `Authorization` header, and the statement-paid log has no amount. Better Stack is a processor in the privacy policy. The API image installs only `@finance/api...`, builds `money` before `contracts`, runs as `node`; `.dockerignore` keeps `.env`/`node_modules` out; `.gitattributes` keeps `*.sh`/`deploy/**` LF.

Setup: `apps/api/.env` (`DATABASE_URL`, `PORT`, `CORS_ORIGIN`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and the optional S3 block for movement attachments — `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE`; absent, attachments answer `503 ATTACHMENTS_UNAVAILABLE` and nothing else is affected; and the email block of specs/032 — `PUBLIC_SITE_URL` (where email links open), optional `EMAIL_FROM`/`EMAIL_REPLY_TO`, and `RESEND_API_KEY`, read ONLY with `NODE_ENV=production`; optional `SUPPORT_INBOX`, where support messages go, empty = contacto@mifik.cl); `CORS_ORIGIN` is a **comma-separated list** (the public site and the app) and `PASSKEY_RP_ID` is optional (defaults to the first origin's host; in production the shared registrable domain, `mifik.cl`); `apps/web/.env` (`VITE_API_URL`, `VITE_LANDING_URL`, optional `VITE_SENTRY_DSN`); `apps/landing/.env` (`PUBLIC_API_URL` — scheme+host+port, no `/api/v1` —, `PUBLIC_APP_URL`, `PUBLIC_SITE_URL`). See each app's `.env.example`. After install, generate the Prisma client: `pnpm --filter @finance/api exec prisma generate`.

## Architecture (big picture)

**pnpm + Turborepo monorepo** with three separately-deployable apps (`api`, `web`, `landing`) + shared packages. TypeScript, **Node 24** (LTS until April 2028, since 2026-12-27: both Dockerfiles and every workflow run the same major; Astro needs ≥ 22.23.4). Migrated from the legacy single Next.js app via specs/001.

- **`apps/api`** — **NestJS 11** (Express 5), the **sole owner of the database** (Prisma 7 / PostgreSQL, connected via the `@prisma/adapter-pg` driver adapter — Prisma 7 no longer accepts a `datasource.url` in `schema.prisma`; the connection string lives in `apps/api/prisma.config.ts` (CLI) and is passed to `PrismaService`'s constructor via `ConfigService` (app runtime); `prisma/seed.ts` builds its own adapter the same way). **Table-first: one DB table = one folder under `src/domains/<table>/`** (kebab-case, matching the table's `@@map`), each split into the four DDD layers `domain/`, `application/`, `infrastructure/`, `presentation/` (specs/009 + the one-table-one-domain amendment below; the old flat `*.service.ts`/`*.repository.ts` skeleton is gone, and tests live in `apps/api/test/{unit,integration,e2e}/` mirroring `src/`). The 41 table-domains: bank-account, billing-settings, credit-statement, card-account, card-limit, account-credit-limit, transaction, wallet-item-dashboard, installment-plan, installment-payment, debt, savings-goal, savings-entry, recurring-expense, user, country, currency, country-currency, country-identifier-type, financial-institution, institution-account-type, transaction-attachment, idempotency-record, mfa-recovery-code, passkey, session, ip-geolocation-cache, consent-record, account-deletion-log, category, exchange-rate, user-email, email-token, custom-field, transaction-field-value, trusted-device, mfa-code, authenticator-model, storage-deletion, movement-template, support-message — plus `import` and `health`, the only folders that own no table. (The `investment` and `etf-price-cache` table-domains existed 2026-08-15 through 2026-09-07 and were removed — see the "Investment tracking removed" amendment below; `AccountType.INVESTMENT` itself is untouched, still a valid `bank-account` type, just not offered when creating/editing an account for now.) Cross-cutting in `src/infra/` (`prisma` single client, `auth` `JwtAuthGuard` + `@CurrentUser`, `http` error filter + `ZodValidationPipe`, `config`, `cron` scheduled automations via `@nestjs/schedule` — each `*.cron.ts` is a thin trigger dispatching a `scope: "system"` command into its domain, e.g. `billing-generation.cron.ts` → `credit-statement`'s `GenerateAllDueStatementsCommand` [that cron was removed; `statement-generation.cron.ts` now generates only statements whose close was scheduled]; there are exactly five crons (three since 2026-10-10, plus, since 2027-01-01, `RecurringExpenseCron`: 09:10/15:10/21:10, records the fixed expenses due, and `StatementPaymentCron`: 09:20/15:20/21:20, pays the card statements due), all in Chile time, and since 2026-10-11 they run ONLY when `infra/config/cron.config.ts`'s `CronSwitch` says so — ON with `NODE_ENV=production`, OFF anywhere else, `CRONS_ENABLED=true|false` overrides (any other value fails at boot); every trigger returns early when off, including the exchange-rate run at boot: `ExchangeRateCron` (08/12/16/20 h + once at boot), `StatementGenerationCron` (daily 00:00 — a scheduled close is the end of its day) and `MaintenanceCron` (daily 03:00 — the idempotency, session, IP-cache, email-link, remembered-device and second-factor-code sweeps (the first three used to be three crons), then the deleted-attachment-file purge (security run-3), then the support-message steps (retry the team notices that failed, delete HELP messages answered 6+ months ago, specs/042), then the FIDO catalog refresh + compromised-passkey review (also once at boot when no catalog is stored), each step isolated so one failure never stops the others)). Global prefix `/api/v1`. **DB table names are kebab-case via `@@map`** (e.g. `bank-account`, `card-account`, `wallet-item-dashboard`); Prisma model names stay PascalCase. Auth is **JWT access+refresh, backed by a real `Session` row per login** (specs/023 — the NextAuth `Account`/`Session`/`VerificationToken` tables removed at the monorepo migration were a different, unrelated thing; this `Session` is new). A session is reached one of two ways: email+password (optionally gated by a TOTP second factor, specs/021) or a registered WebAuthn passkey (specs/022, bypasses both password and MFA entirely, its own strong authentication) — either way, that login's `Session.id` travels as a `sid` claim inside both the access and refresh token it issues, and `JwtAuthGuard` checks that row exists on every request (not just `User.status`), so closing a session revokes its access token immediately rather than only on its next refresh. See the `session` domain-table bullet below for the full mechanism.
  - **bank-account** (specs/003, 007; the aggregate root of the accounts cluster — `card-account`/`card-limit`/`billing-settings`/`credit-statement` are its own table-domains, written only through it): `BankAccount` is **where money or a credit line lives**. `type` (`AccountType`: **CHECKING/SIGHT/SAVINGS/INVESTMENT/CREDIT_LINE/CASH**), `status` (ACTIVE/INACTIVE), `accountNumber` (**bank account number — free text, stored/shown in full; NOT a card PAN**; **required for CHECKING/SIGHT/SAVINGS**, optional for CREDIT_LINE/INVESTMENT/CASH — enforced via a zod refine on create and by the aggregate on update, `ACCOUNT_NUMBER_REQUIRED`), `initialBalance` (seed) + `currentBalance`, which every movement keeps in step (`initialBalance` + Σincome − Σexpense): creating/editing/deleting a transaction applies its signed balance delta inside the movement's own `$transaction` (`transaction/domain/balance-delta.ts` → `BankAccountRepositoryPort.incrementBalanceWithTx`), exactly as it already does for `creditUsed`. **The manual `POST /accounts/:id/reconcile` is gone** (command, handler, aggregate method and UI button removed) — a balance that maintains itself has nothing to reconcile. **The account-level credit pool** (`creditLimit` + `creditUsedInitial`, seed) is the **shared/master cap across every CREDIT-kind card on the account** — this applies not just to a standalone credit card (a `CREDIT_LINE` account) but to **any cardable account that's grown a CREDIT-kind card** (e.g. a checking account's bank add-on credit card); the contract exposes a **derived `creditUsed` = creditUsedInitial + Σexpense − Σincome** (income = card payments; computed on-read via `sumsByAccount`), `"0"` when the account has no credit pool. List filter `?status=active|inactive`; `POST /accounts/:id/status`. List/get also return a 30d `balanceSeries` + `balanceChangePct` (for sparklines). Deleting unlinks transactions (`onDelete: SetNull`).
  - **Investment tracking removed (2026-09-07):** the standalone `investment` table-domain (ETF/
    remunerated-account holdings: `kind`, `symbol`/`shares` or `annualRate`/`principal`, an optional
    link to a `BankAccount`) and its never-implemented companion `etf-price-cache` (Alpha Vantage
    quote cache scaffold — table + ports, no real fetch logic) are both **deleted**: schema models,
    `apps/api/src/domains/investment/` and `.../etf-price-cache/`, their module registrations in
    `app.module.ts`, `packages/contracts/src/investments/`, the seeded rows, and every unit/
    integration/e2e test for them. `ALPHA_VANTAGE_API_KEY` dropped from `.env.example` — it was never
    actually read by any config/service, only reserved for this feature. Reason: not used and not
    planned for a long while, so the code is cut rather than carried as dead weight — reviving it
    later means restoring from git history, not maintaining an unused domain in the meantime.
    **Unaffected:** `AccountType.INVESTMENT` remains a valid `BankAccount` type in the schema/contract
    (a bank account "de inversión" is still representable) — the web `AccountTypeToggle` just
    disables picking it in create/edit (`accounts.form.investmentTypeLocked`, "Próximamente"), and the
    frontend's own `/investments` dashboard route/nav item/domain folder were removed in the same
    session. The AGF/fund-manager institution catalogue (`InstitutionKind.FUND_MANAGER`,
    `institution-account-type` rows offering `INVESTMENT`) is reference data, not this feature, and
    was left untouched.
  - **card-account** / **card-limit** (specs/004, 007): `CardAccount` (table `card-account`) = the physical **payment instrument** (plastic), **always belongs to a `BankAccount`** (`onDelete: Cascade`) — `kind` (`CardKind`: **CREDIT/DEBIT/PREPAID**), `last4` (**only the last 4 digits ever transmitted/stored — full PAN never leaves the browser; no CVV**), `expiryMonth`/`expiryYear`, `isActive`. **Every CREDIT card must resolve to a determinate limit before it can be saved** (mandatory — `CardsService.resolveCreditLimits`, mirrored in `AccountsService.create`'s inline `cards[]` path): the account's **first** CREDIT card becomes its `isPrimary` card (boolean, `@default(false)`, assigned automatically — never user-toggled, at most one `true` per account) — its limit **IS** the account's own `creditLimit`/`creditUsedInitial`, editable from either side (the account's own edit form, or the primary card's own edit form; same underlying value, no `CardLimit` row for it, `limits` always `[]`). Any **additional** CREDIT card on the same account chooses, via `usesAccountPool` (boolean, default `true`), between sharing that same pool (no `CardLimit` rows) or `false` = its own independent sub-limit — one **`CardLimit`** row per currency (table `card-limit`: `limitAmount` + `usedInitial`, exposes a derived `used` the same way the account does), still capped against the account's pool in the account's own currency (`CARD_SUBLIMIT_EXCEEDS_ACCOUNT`); sub-limits in other currencies aren't cross-checked (no FX conversion in this app). Missing/zero limit where one is required throws `CARD_LIMIT_REQUIRED`. **Only CHECKING/SIGHT/CREDIT_LINE accounts can have cards** (`accounts.CARDABLE_ACCOUNT_TYPES`/`isCardableAccountType` in `@finance/contracts`) — SAVINGS, INVESTMENT and CASH never carry a card of their own (real-world: their funds move via transfer into a cardable account first); enforced in `CardsService.create` and `AccountsService.create`'s inline `cards[]` (error code `ACCOUNT_CANNOT_HAVE_CARD`), and mirrored in the web UI (`CardsAside`'s add button, `TransactionCreateModal`'s card field) — both hide/reject for non-cardable types. Nested endpoints `POST/PATCH/DELETE /accounts/:id/cards[/:cardId]`; `POST /accounts` accepts inline `cards[]`. Display masked as `•••• last4`; `CardsAside` in the account-detail view shows every card as a `AccountVisualCard` tile (gradient keyed by `kind`, matching the create-account draft tiles, plus a small "Principal"/"Adicional" badge on CREDIT cards) — clicking one opens `CardDetailModal` (enlarged, centered) with Editar/Eliminar, instead of always-visible buttons under each tile. `CardForm` is a 3-state UI (non-CREDIT: no limit section; CREDIT-becomes-primary: one mandatory amount field in the account's currency, plus an optional repeatable "topes en otras monedas" section excluding that currency; CREDIT-additional: a "Cupo de la cuenta"/"Tope propio" toggle, the latter revealing the repeatable currency/amount rows). `AccountCreateModal`'s account-level cupo fields become read-only once a CREDIT card is drafted (mirrors that card's own limit); `AccountForm` (editing an existing account) likewise disables its cupo fields once a primary card exists. **The primary card can ALSO carry `CardLimit` rows — only for currencies other than the account's own** (that one stays exclusively on `BankAccount.creditLimit`, never duplicated) — an independent, non-cross-checked pool per extra currency (no FX in this app), same mechanism a non-primary card's own sub-limit already uses. The contract exposes a derived **`BankAccount.creditPools: {currency, limit, used}[]`** (the account's own-currency pool + the primary's extra ones; empty for non-credit accounts) — shown in `AccountDetailRoute` as one "Crédito · <moneda>" KPI per pool in the header (since 2026-09-26; it used to be a list in the side column, which also reserved that column for it), and per-card in `CardDetailModal`. The extra-currency limits are editable from the credit card account itself too (`ExtraCurrencyLimits`, under the cupo in `AccountForm`/`AccountCreateModal` — saved onto the primary card), and the block says to enable a currency in Perfil when none is available instead of hiding. Because a single card can now share the pool in one currency while being independently limited in another, `TransactionsRepository.sumsForAccount`/`AccountsRepository.sumsByAccount` are scoped to the account's own currency and only exclude a card from that sum if its `CardLimit` is in _that same currency_ (not "any currency" — a bug this fixed). **`Card.ownUsed`** (derived, moneyString) is a CREDIT card's own Σexpense−Σincome in the account's own currency regardless of whether it shares the pool or has its own `CardLimit` — so a pool-sharing card can display its own individual contribution instead of the fully-combined pool total (which only the no-`card` account-level tile shows); no seed baseline exists per-card the way `creditUsedInitial`/`CardLimit.usedInitial` do, so pre-existing debt not tied to a transaction is invisible here even though it's included in the account's own `creditUsed`. `AccountVisualCard` uses `card.ownUsed` (not `account.creditUsed`) as the "used" half of a pool-sharing card's progress bar. **Superseded (2026-09-27):** a pool-sharing CREDIT card now shows the account's own pool (`account.creditUsed` / `creditLimit`, labelled `accounts.card.creditUsedShared` "Cupo usado · compartido") on `AccountVisualCard` and `CardDetailPanel` — payments are made to the account, never to one plastic, so a shared card's `ownUsed` piled up its purchases with no payment against them (a real account showed +$1,34M on one card and −$913.930 on the primary). A card with its own `CardLimit` still shows that limit and its own usage; the percentage is clamped to 0–100. `ownUsed` itself is unchanged in the contract. **Superseded (2026-09-27): a card's own `CardLimit` in the ACCOUNT's currency is a sub-limit carved out of the global cupo, not a separate pool** — its spending now also moves `creditUsed` and joins the account's open billing period (`MovementPolicy.contribution` returns the amount; only a limit in ANOTHER currency still contributes "0"), so the account's KPI is the total of every card and the sub-limit is an extra, narrower cap. Its usage (`sumsForCard(…, openOnly)`) leaves out rows on a PAID statement, so paying the account frees it. Rows recorded under the old rule aren't migrated (the one real one was fixed by hand). **Cleanup (2026-10-14): no billing-cycle window on a card's usage.** `sumsForCard`/`sumsByCard` lost their `since` argument and `billing-cycle.ts`'s `currentCycleStart` is gone: with a legacy billing day configured, a closed-but-unpaid period's charges fell outside the sub-limit's usage. What a card still owes is decided by `STILL_OWED` alone (not on a PAID statement); in another currency, charges and their payments net out over all time. Every "scoped to the current billing cycle" mention below is history.
    Amendment (`ownUsed` reconciles exactly to `creditUsed`, 2026-08-23): the PRIMARY card's `ownUsed`
    is no longer its own Σexpense−Σincome — it's **`creditUsed` minus every ADDITIONAL CREDIT card's
    own `ownUsed`** (`account-dto.mapper.ts`, `accountToDto`). The primary has no ledger of its own
    (its limit already just mirrors the account's, never a `CardLimit` row) — anything an additional
    card can't specifically claim (a `financeCharge`, which by design has no card; a billing period's
    `carriedOverAmount`, a fact about the STATEMENT, not any instalment) belongs to the primary by
    definition. This makes **Σ(every card's `ownUsed`) always exactly equal `creditUsed`** — no
    residual, no exception. `sumsByCard` (its per-card Σexpense−Σincome, still what feeds every
    ADDITIONAL card's `ownUsed`) also excludes rows on an already-PAID statement (that debt already
    left the pool at payment time) and a CREDIT-plan's purchase movement (would double it against
    `InstallmentPlan.remainingAmount`, added back per card in the same mapper) — both bugs found the
    same way: a real account whose statements got paid showed a card total wildly off from
    `creditUsed`. `docs/PENDING.md` no longer documents any "cards don't sum to the account" gap —
    there isn't one. **`BankAccount.billingCycleDay`** (nullable, 1-28): once set, `creditUsed`/`ownUsed`/a card's own `CardLimit.used` are scoped to the CURRENT billing cycle (since the most recent occurrence of this day, via `accounts/billing-cycle.ts`'s `currentCycleStart`) instead of all-time — usage genuinely resets each cycle (transactions aren't deleted, they just stop counting toward the current limit/display once the next cut-off passes); `null` (the default) keeps the old all-time behavior. Applies uniformly to every card sharing the account (one statement covers all of them) — a card has no billing day of its own. **Correctness fix bundled with this feature:** for any account type OTHER than `CREDIT_LINE` (i.e. one that merely grew an add-on credit card), `sumsForAccount`/`sumsByAccount` previously summed _every_ transaction on the account (debit-card spend, cash, salary/other income) toward the credit pool — now scoped to only EXPENSE via a pool-sharing CREDIT card, since unrelated account activity has nothing to do with the credit line (this app also has no way to record "a payment toward this specific add-on card" apart from ordinary account income, so income is never subtracted in this case — a documented limitation, not a bug). A standalone `CREDIT_LINE` account is unaffected (unchanged: every transaction on it already is a credit-line one by construction). **`AccountCreateModal`'s creation flow for `CREDIT_LINE` no longer requires a separate "add card" step for the primary**: since a standalone credit-line account has no real bank account behind it, its generic "Número de cuenta" field is replaced by "Últimos 4 dígitos" + "Vencimiento" (the same `last4`/`expiryMonth`/`expiryYear` a card needs) — combined with the account's own already-shown `creditLimit`/`creditUsedInitial`, the modal constructs the primary `CreateCard` entry itself (`kind: "CREDIT"`, `usesAccountPool: true`, `limits: [{currency, limitAmount: creditLimit}]`) and puts it first in the submitted `cards[]`, so the backend's existing "first CREDIT card becomes primary" resolution picks it up with no schema/API change needed. The modal's "Tarjetas" section (renamed "Tarjetas adicionales" for this type) is therefore always additional-only for `CREDIT_LINE` — `CardForm`'s `hasExistingPrimary` is forced `true` regardless of what's drafted there. Unaffected: editing an existing account (`AccountForm`) and any OTHER account type growing an add-on card still go through the normal `CardsAside` → "Añadir tarjeta" flow.
    Amendment (persisted `creditUsed` + "pagar facturación", 2026-07-25): `BankAccount.creditUsed` is
    now a **persisted column**, not derived on read — seeded from `creditUsedInitial` at creation,
    then incremented/decremented directly by `TransactionsService` on transaction create/update/delete
    (see below) and decremented by paying a statement. **`BankAccount.billingCycleDay` no longer
    scopes any sum to a time window** — it's purely informational now (no automatic reset); the old
    "usage resets each cycle" behavior is gone, replaced by an explicit **`POST /accounts/:id/pay-credit`**
    (requires `creditUsed > 0`) that logs a **`CreditStatement`** row (table `credit-statement`:
    `accountId`, `amount`, `paidAt`) and resets `creditUsed` to `0` — history via
    `GET /accounts/:id/credit-statements`. New `BankAccount.paymentMethod`
    (`BillingPaymentMethod`: MANUAL default/AUTOMATIC) is a stored preference only — `AUTOMATIC` has
    no functional effect yet (see `docs/PENDING.md`). **`CardLimit.used` (a card's own independent
    sub-limit) is unchanged** — still derived from transactions the old way; this persistence model
    covers only the account-level shared pool (v1 scope). `AccountCreateModal` no longer asks for
    `status`, `billingCycleDay`, or `paymentMethod` at creation — every new account starts
    `ACTIVE`/unconfigured/`MANUAL` and these are only editable afterward via `AccountForm` or the
    existing status toggle button in `AccountDetailRoute`; a warning badge (click opens a dedicated
    `BillingSettingsModal`, not the full edit form) shows next to the account name while a
    credit-pool account has no billing day configured.
    Amendment (`BillingSettings` split + locked `AUTOMATIC`, 2026-07-25): `billingCycleDay`/
    `paymentMethod`/`paymentDueDay` moved off `BankAccount` into their own **`BillingSettings`**
    model (table `billing-settings`, 1:1 via `accountId` unique FK, `onDelete: Cascade`) — kept
    separate so this config can be reviewed/maintained independently instead of growing the
    accounts table. `AccountsRepository.upsertBillingSettings` creates-or-updates it;
    `AccountsService.create`/`update` call it after the base account write; `withCards` includes
    `billingSettings` on every read. The API contract shape is unchanged (`BankAccount.billingCycleDay`/
    `paymentMethod` still flat fields — the join is internal). `TransactionsRepository.findAccount`
    and `CardsRepository.accountExists` now select `billingSettings.billingCycleDay` instead of a
    scalar column. **New `BillingSettings.paymentDueDay`** (nullable Int) is a reserved-but-unused
    column — the "AUTOMATIC" payment method option is **locked in the UI** (`shared/ui/segmented.tsx`
    gained per-option `disabled`/`disabledReason`, rendered as a genuinely native-`disabled` button —
    no click handler fires at all, just a title tooltip explaining why; used in both `AccountForm`
    and the new `BillingSettingsModal`) until the payment-due-date format is actually decided (see
    `docs/PENDING.md`).
    Amendment (días hábiles billing + a real payment due date, 2026-08-24): billing can now run on
    **business days** instead of a fixed day of the month — días hábiles becomes the default for new
    accounts. New **`BillingSettings.cycleType`** (`BillingCycleType`: `BUSINESS_DAY` default |
    `CALENDAR_DAY`) decides how `billingCycleDay` is counted: `BUSINESS_DAY` counts Mon-Fri days
    excluding Chilean public holidays (feriados legales — the new **`date-holidays`** dependency,
    Chile only, matching the MVP's single market) since the PREVIOUS period's close, matching a real
    issuer's cadence (e.g. **BCI: 20 días hábiles** to generate); `CALENDAR_DAY` is the original fixed
    day-of-month behavior, kept for accounts already configured that way. Both compute the same
    closing boundary through one function, `billing-settings/domain/billing-cycle.ts`'s
    `nextBoundaryAfter(periodStart, billingCycleDay, cycleType)` — only the counting rule branches.
    **`BillingSettings.paymentDueDay` stops being a reserved/unused column**: it is now business days
    (días hábiles only — there's no calendar-day alternative for this one yet) counted DIRECTLY from a
    period's own close — the same mechanism generation's `nextBoundaryAfter` already uses, just
    anchored to `closedAt` instead of `periodStart` — at which payment is due (e.g. **BCI: closes with
    22 Jul → 10 días hábiles → due 5 Aug**, and that same close also starts the clock for the NEXT
    closing, 20 días hábiles later on 20 Aug, from which its own 10-día-hábil due date runs in turn).
    `paymentDueDate(closedAt, paymentDueDay)` is a direct call to `addBusinessDays`, exposed as the new
    **`CreditStatement.dueDate`** (null while OPEN, or when the account has no `paymentDueDay`
    configured) and shown in `BillingSection` next to every unsettled period. This is **informational
    only** — no automatic payment execution exists yet; `paymentMethod: AUTOMATIC` stays locked in the
    UI (see `docs/PENDING.md`, whose point 1 this amendment resolves). `AccountForm`/
    `BillingSettingsModal` gain a `cycleType` Segmented (días hábiles / día del mes) and a
    `paymentDueDay` field, with the billing-day field's label/placeholder/hint switching to the
    business-days wording when `cycleType` is `BUSINESS_DAY`. **Known, documented limitation**:
    `currentCycleStart` — the helper that still scopes a card's own independent `CardLimit` sub-limit
    to "since the current cycle began" (the account-level shared pool stopped needing this once
    `creditUsed` became persisted, 2026-07-25) — has no fixed day-of-month to reconstruct a
    `BUSINESS_DAY` cycle's start from `now` alone, so it now returns `null` for such accounts; that
    sub-limit reverts to all-time scoping there, same as an account with no cycle configured at all
    (see `docs/PENDING.md` point 4). No migration: `db push` regenerates `BillingSettings.cycleType`
    at its default; the seed sets the main seeded credit account to `BUSINESS_DAY` (20/3, mirroring
    BCI) and keeps a second one on `CALENDAR_DAY` to demonstrate both modes.
    Amendment (payment due date gets its own independent cycle type, 2026-08-29): the "días-hábiles
    only, no calendar-day alternative yet" limitation above is resolved. New
    **`BillingSettings.paymentDueCycleType`** (`BillingCycleType`, `BUSINESS_DAY` default |
    `CALENDAR_DAY`) decides how `paymentDueDay` is counted — **independent of `cycleType`**
    (generation): an issuer can generate on a fixed day-of-month but still owe payment N días hábiles
    later, or vice versa, so the two are never coupled. `paymentDueDate(closedAt, paymentDueDay,
paymentDueCycleType)` gained a CALENDAR_DAY branch (the first occurrence of `paymentDueDay` as a
    day-of-month strictly after `closedAt`) via a new shared helper, `nextCalendarDayAfter`, that also
    now backs `nextBoundaryAfter`'s own CALENDAR_DAY branch — the same "day-of-month, strictly after
    anchor" rule, so the two can't drift apart. `AccountForm`/`BillingSettingsModal` gain a SECOND,
    independent días-hábiles/día-del-mes Segmented for payment (next to generation's own), and the
    `paymentDueDay` field's label/placeholder/hint switch on `paymentDueCycleType` the same way
    `billingCycleDay`'s already switch on `cycleType`. No migration: `db push` regenerates
    `BillingSettings.paymentDueCycleType` at its `BUSINESS_DAY` default; the seed's `CALENDAR_DAY`
    demo account (Visa Crédito, Banco de Chile) now pairs CALENDAR_DAY generation with a
    BUSINESS_DAY payment due date, to demonstrate the two being configured independently.
    Amendment (billing periods + automatic generation + real payments, 2026-07-25): the old
    one-shot `POST /accounts/:id/pay-credit` (which just zeroed `creditUsed`) is replaced by a
    full billing-period model. **`Transaction.creditStatementId`** links a contributing movement,
    at creation time, to whichever `CreditStatement` is currently OPEN for the account
    (`TransactionsRepository.findOrCreateOpenStatement`) — never reassigned by date on edit.
    `CreditStatement` has no stored `status`; it's derived from `closedAt`/`paidAt`: **OPEN**
    (`closedAt` null, still accumulating — `amount` is computed LIVE as the sum of its linked
    transactions, so edits/deletes/additions update it with no manual correction needed) →
    **PENDING** (`closedAt` set by generation, awaiting payment, amount still live) → **PAID**
    (`paidAt` set, `amount` frozen at pay time — only now correctable via `PATCH
/accounts/:id/credit-statements/:id`, `{amount}`, no cascade to the linked payment transaction
    or to `creditUsed`, same deliberate no-cascade spirit as before). Once a transaction's
    statement is PAID, editing/deleting it never touches `creditUsed` again (already settled).
    **`BillingGenerationService`** (`domains/accounts/billing-generation.service.ts` — retired by
    the DDD + CQRS amendment below; this logic is now
    `application/commands/generate-statements.handler.ts` + the `BillingEligibilityStrategy`
    implementations in `domain/`) closes the
    OPEN statement once `BillingSettings.billingCycleDay` passes, gated on eligibility (account +
    relevant credit card both `ACTIVE`) and on there being anything to close (no usage → no
    statement was ever opened → nothing happens) — shared by a **daily cron**
    (new **`src/infra/cron/`** module — `cron.module.ts` + `billing-generation.cron.ts`, using the
    new **`@nestjs/schedule`** dependency, `EVERY_DAY_AT_3AM`, iterates every user's due accounts)
    and the **manual "Generar facturación" button** (`POST /accounts/:id/generate-statements`).
    Amendment (statements generated with the bank's dates; billing configuration removed,
    2026-10-06): **supersedes every automatic-generation rule above.** The billing-cycle
    configuration (billing day + its cycle type, payment due day + its cycle type, payment method)
    is **gone from the UI** — `AccountForm`'s "Facturación" tab, `BillingSettingsModal`, the
    "facturación sin configurar" badge/notice and `AccountCard`'s "Factura el día N" line were
    deleted; "% pago mínimo" stays, moved to `AccountForm`'s "Más detalles". Deferred until the
    real issuer cycles are researched (`docs/PENDING.md`, Cuentas — facturación §0); the
    `BillingSettings` columns and `billing-cycle.ts` remain only as a fallback for
    `nextClosingDate`/`dueDate` of accounts configured before. **The daily billing cron is removed**
    (`billing-generation.cron.ts`, `GenerateAllDueStatementsCommand`/Handler,
    `listDueForBilling`, `accountIdsWithCycleDay`): nothing closes on its own. **`POST
/accounts/:id/generate-statements` now requires a body** (`accounts.generateStatementSchema`:
    `periodStart`, `closedAt`, `dueDate` — instants; the web sends the START of the first day and
    the END of the close/due days in the user's zone, so a movement recorded at local midnight on
    the closing day falls inside the window `[periodStart, closedAt)`). `GenerateStatementsHandler`:
    refuses an ineligible account (`STATEMENT_GENERATION_NOT_ALLOWED`), dates out of order
    (`STATEMENT_DATES_INVALID`) and a start
    before the account's last close (`STATEMENT_PERIOD_OVERLAPS` — also what makes a replay safe);
    creates the account-currency open period if there's none; then in ONE `$transaction`, for every
    open period (one per currency): `CreditStatement.generate(dates)` (moves `periodStart`, sets
    `closedAt` and the new persisted **`CreditStatement.dueDate`**), re-links movements dated in
    `[start, close)` to it, opens the next period at `closedAt + 1ms`
    (`findOrCreateCarryOverTargetWithTx`) and moves every movement dated after the close there, and
    stamps the instalments due by the close (account currency). `statement-dto.mapper.ts` returns
    the stored `dueDate` first, the legacy derived one otherwise. Web: "Generar facturación" opens
    **`GenerateStatementPanel`** (a `FormSurface` panel: Fecha de inicio — pre-filled by
    `accounts.suggestedPeriodStart`, the day after the latest close —, Fecha de cierre — today —,
    Fecha de pago — required), with local checks mirroring the server's and the open periods'
    accumulated amounts. i18n `accounts.generate.*`.
    Amendment (editing a statement's dates, 2026-10-07): **`PATCH
/accounts/:id/credit-statements/:statementId/dates`** (`accounts.updateStatementDatesSchema`,
    same shape/rules as generating; answers the whole list) — `UpdateStatementDatesCommand`/Handler.
    Applies to the statement AND its siblings in other currencies (same `closedAt`, generated
    together). The due date can always change; start/close only while none of them is settled
    and the close only on the latest closed statement (`STATEMENT_DATES_LOCKED`, 409); an OPEN
    period answers `STATEMENT_NOT_CLOSED`; plus the generation checks (`STATEMENT_DATES_INVALID`,
    `STATEMENT_PERIOD_OVERLAPS` against the previous close). When the
    window moves, one `$transaction` re-links `[start, close)` to it, re-anchors the open period
    at `close + 1ms` (`CreditStatement.reanchor`) and moves later movements there, and moves the
    instalments with the close: new
    `InstallmentPlanRepositoryPort`/`InstallmentPaymentRepositoryPort.unstampDueAfterWithTx`
    un-bills unpaid ones now due after it, `stampBillableWithTx` bills those now due before it.
    Web: `StatementDetailPanel` shows "Vence el …" and an "Editar fechas" button for a generated
    period, which opens `GenerateStatementPanel` in edit mode (`statement` prop: fills the three
    dates, disables start/close as the server would, sends an untouched day back as its original
    instant so legacy closes never read as a move). i18n `accounts.generate.edit*`/`locked*`.
    Amendment (dates ahead allowed, 2026-10-07): start, close and due date may all be in the
    future — a statement can be generated before the bank's cut-off (`STATEMENT_CLOSE_IN_FUTURE`
    and its web check are gone). Such a period is closed (PENDING) but still RECEIVES what is
    dated inside it until the close comes: `findOrCreateOpenForAccount(…, occurredAt)` first looks
    for an unsettled, untransferred period with `periodStart <= occurredAt <= closedAt` and
    `closedAt > now`, and create/update movement and create/update transfer pass the movement's
    date (the statement importers still link to the open period). Instalments due by that close
    are stamped "Facturada" at generation, as before.
    Amendment (editing the open period schedules, never closes, 2026-10-07): **editing dates
    never generates a statement.** `PATCH …/credit-statements/:id/dates` on the OPEN period
    (previously `STATEMENT_NOT_CLOSED`) only SCHEDULES: new nullable
    **`CreditStatement.plannedCloseAt`** + the period's `dueDate` + `periodStart` are saved on it
    and its siblings in other currencies (`CreditStatement.scheduleClose`); it stays open, no
    period is created, no movement moves. The close arrives → **`StatementGenerationCron`**
    (`infra/cron/`, hourly, thin trigger) dispatches the system command
    `GenerateScheduledStatementsCommand` → `GenerateScheduledStatementsHandler`, which reads
    `CreditStatementRepositoryPort.listDueScheduled(now)` (open, `plannedCloseAt <= now`, has a due
    date; one entry per account) and runs the SAME user-scoped `GenerateStatementsCommand` a person
    triggers, per account; one failing account is logged and skipped, never stops the rest.
    `generate()` clears `plannedCloseAt`. **"Generar facturación" still forces it at any time** and
    now starts from what is scheduled (close/due prefilled). The DTO's `nextClosingDate` returns
    `plannedCloseAt` first, then the legacy billing-day projection. Editing a CLOSED statement's
    dates is unchanged (real move; it re-anchors the existing open period, never creates one).
    Web: `GenerateStatementPanel` takes the open period too (`scheduling`: no locks, own
    description/toast `accounts.generate.schedule*`), the row's "Editar fechas" calendar icon and
    header's "Generar facturación" button forces the close; the open period's row icon and detail
    panel offer only "Editar fechas" (the detail panel's "Generar facturación" was removed).
    `StatementDetailPanel` lists a period's movements a page at a time: `useInfiniteTransactions`
    (now takes `{ enabled }`) filtered by `creditStatementId`, a "Mostrar más" button, and
    "Mostrando N de M" from `useTransactionsSummary`'s `total` (i18n
    `accounts.detail.statementShowMore`/`statementShown`).
    Also a calendar icon "Editar fechas" in every generated period's row (both layouts) of
    `BillingSection`; an OPEN period's detail offers "Generar facturación" instead (it has no
    dates of its own until generated, `accounts.generate.openHint`).
    **The billing table**: one row per generated statement, newest first, with the OPEN period on
    top as its own "Abierta" row ("29 sept 2026 – hoy", Pago "Por facturar", its Prepagar in the
    row). Columns Período · Pago (due date, red "Vencida" once past, or the paid date) · Estado ·
    Monto · actions in fixed slots (sync, editar fechas, pagar/prepagar; `ActionSlot` keeps the
    columns aligned). Seed:
    every credit card account carries a chain of generated statements (closes on its day at the
    end of the day in Chile, next starts the following local midnight, `dueDate` = close + 12
    days, older ones paid) and its `BillingSettings` row holds only defaults (no cycle).
    Amendment (`CreditStatement.nextClosingDate` — projected close for an OPEN period,
    2026-09-12): the contract gains a derived, non-persisted **`nextClosingDate`** — the account's
    `billingCycleDay`/`billingCycleType` boundary counted from `periodStart`
    (`billing-cycle.ts`'s `nextBoundaryAfter`, same function `closeIfDue` already uses to decide
    whether to close), computed in `statement-dto.mapper.ts` for every call site. Null once the
    period is closed (it has its own real `closedAt` by then) or when the account has no
    `billingCycleDay` configured. Lets the web `BillingSection` show a real deadline ("20/7 – 20/8")
    instead of the misleading "20/7 – hoy", and **disable "Generar facturación" before that date** —
    the button used to fire the request regardless and rely on `closeIfDue`'s own silent no-op,
    which left the user unsure whether anything happened. The confirm dialog also gained a preview
    box (period range + live accumulated amount) so generating isn't a leap of faith.
    **Paying** (`POST /accounts/:id/credit-statements/:id/pay`, `{fromAccountId}`, any account type
    except `CREDIT_LINE`) atomically creates a real EXPENSE `Transaction` on that account (visible
    in its own Movimientos like any other expense), decrements the credit account's `creditUsed`
    by the statement's amount (not a full reset — purchases after the period closed land in the
    next OPEN period and still count, so a remainder can remain after paying), and freezes the
    statement as PAID (`AccountsRepository.payStatement`, one Prisma interactive transaction).
    Amendment (partial payments + minimum payment + payment date/reference, 2026-08-07):
    a period can now be settled in SEVERAL payments. **`CreditStatement.paidAmount`** (new column)
    accumulates what has been settled; the derived status gains **`PARTIALLY_PAID`**
    (`domain/states/partially-paid-state.ts`) between PENDING and PAID, and `amount` freezes only
    once the period is fully settled — while partially paid it is still the LIVE sum of its linked
    transactions, so a partially paid period refuses `correctAmount` exactly as PENDING does.
    `CreditStatement.pay` became **`payTowards(periodAmount, amount, …)`**: the period's total is
    passed IN (it isn't stored until settled), the payment must be positive and must not exceed
    `remainingFor(periodAmount)` — an overpayment throws **`PAYMENT_EXCEEDS_REMAINING`** rather than
    being capped, and a non-positive one throws `INVALID_PAYMENT_AMOUNT`. `creditUsed` is decremented
    by the amount ACTUALLY paid, not by the period's total. `POST /accounts/:id/credit-statements/:id/pay`
    accepts optional `amount` (omitted = settle everything owed), `paidAt` (dates the created EXPENSE)
    and `reference` (carried onto that movement's `observation`). **`BillingSettings.minimumPaymentPercent`**
    (new column, nullable Decimal) is the per-account minimum-payment rule — there is no universal
    one, so an account without it configured simply HAS no minimum and the UI offers no such option;
    exposed as `BankAccount.minimumPaymentPercent` and editable from `AccountForm` and
    `BillingSettingsModal`. The contract's `CreditStatement` now also carries `paidAmount`,
    `remainingAmount`, `minimumAmount` and a derived **`breakdown`** (`purchases` vs `installments` +
    `installmentCount`), computed from the period's own linked transactions via the new
    `TransactionSumsRepositoryPort.breakdownForStatement` — never stored, and deliberately WITHOUT an
    "interest" figure, which the model has no concept of. All three statement DTOs are built by one
    shared `application/statement-dto.mapper.ts` so remaining/minimum can't drift between the list
    query and the pay/correct commands. Web: the old centered pay modal became
    **`PayStatementPanel`** (a `SidePanel`, like the card/account panels) with a Total/Mínimo/Otro
    monto segmented control, the period breakdown, the source account's balance before and after,
    what would remain owed, plus payment date and reference.
    Amendment (a partial payment settles the period; the shortfall is carried forward, 2026-08-12):
    the multi-payment model above is **superseded**. **Any** payment — the total, the account's
    minimum, or any figure between — now SETTLES the period: `paidAt` is stamped and `amount` freezes
    at the period's real total (not at what was paid). What the payment didn't cover is rolled into
    the next period as the new column **`CreditStatement.carriedOverAmount`**, and the settled period
    records where it went in **`carriedToId`**. A period therefore never stays half-payable and the
    derived status is back to OPEN → PENDING → PAID — **`PARTIALLY_PAID` and `PartiallyPaidState` are
    gone** (contract enum, badges and the "Pagado hasta ahora" row too). A period's total owed is
    `CreditStatement.totalFor(linkedSum)` = its linked transactions **plus** `carriedOverAmount` — the
    carry-over is a figure of its own, deliberately NOT a synthetic "saldo anterior" movement, which
    "Sincronizar pagos" (recomputing from real movements) would erase. `PayCreditStatementHandler`
    resolves the receiving period inside the same `$transaction`
    (`findOrCreateCarryOverTargetWithTx` — the account's OPEN period excluding the one being paid,
    or a fresh one starting at its `closedAt` — then `addCarriedOverWithTx`). Unchanged: `creditUsed`
    drops only by what was ACTUALLY paid (the shortfall is still used credit, now owed in the next
    period) and an overpayment still throws `PAYMENT_EXCEEDS_REMAINING`. `syncAmount` gained a third
    case: a period settled with a shortfall keeps its payment and pool untouched and instead returns
    a **`carryOverDelta`** applied to its successor. `remainingAmount` is always `"0"` once paid.
    Web: `PayStatementPanel` shows "Saldo de la facturación anterior" in the breakdown and labels the
    leftover "Pasa a la próxima facturación"; `BillingSection` annotates each period's amount with
    what it inherited and what it rolled over.
    Amendment (a shortfall payment reports PARTIALLY_PAID, 2026-08-13): the carry-forward mechanism
    above is unchanged (any payment settles the period, `amount` freezes at the real total, the
    shortfall rolls into the next period), but a period settled for LESS than its total now derives
    **`PARTIALLY_PAID`** instead of PAID — `PartiallyPaidState` is back
    (`domain/states/partially-paid-state.ts`), chosen in `CreditStatement.state` when `paidAt` is set
    and `paidAmount < amount`. It is TERMINAL, same as PAID (`canPay()`/`canClose()` false): the debt
    lives in the successor period, so nothing is payable here again. Contract's
    `creditStatementStatus` regains the value. **Consequence: "settled" must be tested as
    `paidAt !== null`, never `status === "PAID"`** — `BillingSection` now groups and hides its
    "Pagar" button by `isSettled(s)`, and shows "pagado X de Y" (`billingPaidPartially`) on such a
    period in both layouts; the badge variant is `warning`, and the paid-periods heading became
    "Períodos liquidados"/"Settled periods".
    Amendment (correcting a payment, 2026-08-13): a settled period's PAYMENT is correctable via
    **`PATCH /accounts/:id/credit-statements/:statementId/payment`** (`{amount}`,
    `UpdateStatementPaymentCommand`/Handler, `CreditStatement.changePaidAmount`, contract
    `updateStatementPaymentSchema`) — bounded by the period's computed total
    (`PAYMENT_EXCEEDS_REMAINING`), positive (`INVALID_PAYMENT_AMOUNT`), settled periods only
    (`STATEMENT_NOT_PAID`). This is NOT the retired manual amount correction: the period's total
    still comes from its movements (`sync`) and is never typed in; only `paidAmount` moves. One
    `$transaction` moves everything derived from it — the payment movement's amount, the SOURCE
    account's balance (`incrementBalanceWithTx`), `creditUsed`, and the carry-over on the successor
    period (resolved/created when a period previously paid in full becomes short). Correcting up to
    the full total turns the period back into PAID. Web: `EditStatementPaymentPanel` (a `FormSurface`
    panel showing total / paid-so-far / new amount / what rolls over), opened by the "Modificar pago"
    button that only appears on a PARTIALLY_PAID row; `useAccountMutations.updateStatementPayment`
    invalidates accounts, statements and transactions.
    Amendment (statement reconciliation replaces manual correction, 2026-08-07): the manual
    "correct a PAID statement's amount" is **gone** — `PATCH /accounts/:id/credit-statements/:id`,
    `CorrectStatementAmountCommand`/Handler, `updateCreditStatementSchema`,
    `CreditStatement.correctAmount` and the State's `canCorrectAmount` were all removed (typing a
    number in by hand could agree with nothing). In its place, **`POST
/accounts/:id/credit-statements/:id/sync`** (`SyncStatementCommand`/`SyncStatementHandler`)
    reconciles a period against reality, and its button ("Sincronizar pagos") sits on EVERY row of
    the Facturación table, paid or not. What it does, in one `prisma.$transaction`: (1) recomputes
    the period from its **DATE WINDOW** (`periodStart` → `closedAt ?? now`) via the new
    `TransactionSumsRepositoryPort.netForPeriod` — scoped like the live pool sums (a `CREDIT_LINE`
    counts every movement on the account; any other account counts only EXPENSE through its
    pool-sharing CREDIT cards); (2) **re-links** those movements to this statement
    (`TransactionWriterRepositoryPort.relinkToStatementWithTx`), which is what fixes a movement
    back-dated into a closed period — movements are linked to whichever period was OPEN at creation
    and never re-linked by date; (3) writes the recomputed figure through the new
    `CreditStatement.syncAmount`, which for a SETTLED period also moves `paidAmount` to the new total
    (so it stays PAID) and returns the delta; (4) updates that period's payment movement to the new
    amount (`updateAmountWithTx`) and (5) corrects `BankAccount.creditUsed` by the same delta —
    closing the documented gap where editing a movement of an already-paid period deliberately leaves
    the pool untouched. An unsettled period only gets its stored figure and links fixed (its amount is
    the live sum anyway). Web: `useAccountMutations.syncStatement` invalidates accounts, statements
    AND transactions, since all three can move.
    Web: `AccountDetailRoute` gained a **Movimientos/Facturación** tab switcher
    (`shared/ui/tabs.tsx`) — the old sidebar `CreditPaySection` is gone, replaced by
    `domains/accounts/components/BillingSection.tsx` (table of periods/amounts/status/actions,
    pay-from-account modal, correct-paid-amount modal, generate button).
    Amendment (backend DDD + CQRS migration, 2026-07-25, specs/009-ddd-cqrs-architecture):
    **`apps/api`'s `accounts` domain is the reference implementation for a repo-wide migration off
    the flat `module/controller/service/repository` skeleton onto full tactical DDD + CQRS** —
    **all 11 domains are now migrated**; no `*.service.ts`/`*.repository.ts` file remains under
    `src/domains/`, so mirror `accounts` for anything new. The old `accounts.service.ts`/
    `accounts.repository.ts`/`cards.service.ts`/`cards.repository.ts`/
    `billing-generation.service.ts` are **retired** — every business rule/behavior described above
    is unchanged, only where the code enforcing it lives. New structure under
    `apps/api/src/domains/accounts/`: **`domain/`** (`BankAccount` aggregate — cardable/account-number/
    credit-limit invariants; `CreditStatement` aggregate with a **State** pattern for its
    OPEN→PENDING→PAID lifecycle, one class per stage in `domain/states/`; `BillingEligibilityStrategy`
    — a **Strategy** per account shape, `CreditLineEligibility`/`AddOnCardEligibility`; domain events
    `StatementClosedEvent`/`StatementPaidEvent`/`AccountDeactivatedEvent`; repository **ports**
    `BankAccountRepositoryPort`/`CreditStatementRepositoryPort`; `domain/errors.ts`), **`application/`**
    (one command + handler pair per mutation — `pay-credit-statement`, `generate-statements` +
    `GenerateAllDueStatementsCommand` for the cron [`scope: "system"`, the one named/typed exception
    to per-user command scoping], `correct-statement-amount` (both since replaced — see the
    reconciliation amendment below), plus create/update/remove
    account and add/update/remove card; one query + handler pair per read —
    `list-accounts`/`get-account`/`list-credit-statements`; `LogStatementPaidListener` is the
    reference **Observer** subscriber, proving a new reaction attaches with zero changes to the
    publishing code), **`infrastructure/`** (`PrismaBankAccountRepository`/
    `PrismaCreditStatementRepository` — the ONLY files in this domain allowed to import
    `@prisma/client`, implementing the domain's ports — **Adapter** pattern), **`presentation/`**
    (`accounts.controller.ts` rewritten as a thin **Facade**: translates each request into a
    command/query via `CommandBus`/`QueryBus`, using the new `ZodParamsPipe` — mirrors
    `ZodValidationPipe` but for path params, e.g. `:id` — for every route param). Every
    `*CommandHandler`/`*QueryHandler` extends a shared **Template Method** base class
    (`BaseCommandHandler`/`BaseQueryHandler`, `apps/api/src/infra/cqrs/`, built on `@nestjs/cqrs`'s
    `CommandBus`/`QueryBus`/`EventBus`) fixing a load → handle → persist → publish skeleton.
    Cross-cutting logging/timing is the **Decorator**: `infra/cqrs/handler-logging.interceptor.ts`,
    registered once as a global `APP_INTERCEPTOR` in `app.module.ts` (never a `Logger` call inside a
    handler, never a hand-wrapped `CommandBus.execute`).
    **Cross-aggregate persistence** (paying a statement touches `CreditStatement` + a new
    `Transaction` + `BankAccount` in one atomic step): `PayCreditStatementHandler` overrides
    `persist()` to wrap all three saves in one `prisma.$transaction(...)` — a documented pragmatic
    exception to one-aggregate-per-transaction purity, not a violation of it. Domain events dispatch
    **synchronously by default** (a failing listener surfaces in the same request). Tests moved out of
    `src/` into `apps/api/test/{unit,integration,e2e}/`, mirroring `src/domains/accounts/<layer>/` —
    `apps/api/test/setup-env.ts` (Vitest `setupFiles`) loads `apps/api/.env` so suites that build
    `PrismaService` from a bare `new ConfigService()` find `DATABASE_URL` (`TEST_DATABASE_URL`
    overrides it when set); `test:unit` runs with **zero** database connections (aggregates/states/strategies/handlers all use
    fake ports); `test:integration` exercises the Prisma adapters + the pay-statement transaction's
    rollback guarantee against a real test DB; `test:e2e` drives the full HTTP flow through the
    Facade controller. **No public API/contract change** — `@finance/contracts`'s `accounts` shapes
    are untouched; this is a pure internal reorganization. Full pattern + rationale:
    `docs/{english,spanish}/ARCHITECTURE.md` §12a; spec/plan/tasks: `specs/009-ddd-cqrs-architecture/`.
    Amendment (one table = one domain, 2026-07-30): the 11 business domains were **split by table**
    — every table in `schema.prisma` now has its own folder `src/domains/<table>/` and **exactly one
    adapter may query it**. The former `accounts` folder became `bank-account` + `card-account` +
    `card-limit` + `billing-settings` + `credit-statement`; `transactions` → `transaction`;
    `savings` → `savings-goal` + `savings-entry`; `installments` → `installment-plan` +
    `installment-payment`; `reference` → `country` + `currency` + `country-currency` +
    `country-identifier-type` + `financial-institution`; `auth` → `user`; `wallet` →
    `wallet-item-dashboard`; `debts`/`recurring`/`investments` → singular; `etf-price-cache` gained a
    folder even though its feature is deferred. `import` and `health` are the only table-less folders
    (`import` writes movements via the `transaction` domain's writer port). **Aggregate boundaries are
    unchanged**: `CardAccount`/`CardLimit`/`BillingSettings` are still entities of the `BankAccount`
    aggregate and are only written through it (their per-table domains own the table, never the
    rules) — same for `InstallmentPayment` under `InstallmentPlan` and `SavingsEntry` under
    `SavingsGoal`. Two consequences to respect when adding code: (1) a Prisma `include` across tables
    is replaced by **composing the other table's port** (`PrismaBankAccountRepository` injects the
    card/limit/billing/institution ports; `PrismaTransactionRepository` moves the credit pool via
    `BankAccountRepositoryPort.incrementCreditUsedWithTx`) — cross-table atomicity still comes from a
    single `prisma.$transaction(...)` whose participants each expose a `*WithTx` method; (2) each
    table has a **`<table>.data.module.ts` leaf** (exports only its port→adapter binding, imports no
    other domain) plus an optional **`<table>.module.ts`** with handlers/controllers that imports the
    leaves it reads — orchestration depends on leaves, never the reverse, which is what keeps the
    graph acyclic where two tables reference each other (`transaction` ⇄ `bank-account`,
    `credit-statement` ⇄ `bank-account`). Public URLs are unchanged: `/accounts/:id/credit-statements*`
    and `/generate-statements` moved to `credit-statement`'s own Facade, `/countries`,
    `/institutions` and `/currencies` to theirs. No contract change. Shared test helpers:
    `test/unit/support/fake-ports.ts` (fake port per table + an `accountAggregate` builder) and
    `test/integration/support/repositories.ts` (composes the real adapter graphs).
    Amendment (PREPAID is an ACCOUNT, not a card pot — specs/011, 2026-08-14): the previous
    "a prepaid card holds its own money" model is **superseded and removed**. Prepaid is its own
    product: **`AccountType.PREPAID`** — an account with `accountNumber` (required: it is funded by
    transferring to it), institution (bank or non-bank issuer, unfiltered), currency and its own
    balance, which **can never go negative**. `CardAccount.prepaidBalance`/`prepaidInitialBalance`,
    `BankAccount.prepaidPot`, `MovementPolicy.prepaidDelta`, the ports' `prepaidDeltas`,
    `CardAccountRepositoryPort.incrementPrepaidBalanceWithTx`, `accountBalanceDelta`,
    `POST /accounts/:id/cards/:cardId/load` (+ its command/handler), `loadPrepaidCardSchema` and
    `LoadPrepaidPanel` are all **gone**: a prepaid card is a channel onto its account's balance,
    exactly like a debit card, so an expense through one moves the ACCOUNT's `currentBalance` like
    any other. **`CARDABLE_ACCOUNT_TYPES` is replaced by the matrix `ALLOWED_CARD_KINDS`**
    (`@finance/contracts`) + `allowedCardKinds`/`isCardKindAllowed`, with `isCardableAccountType`
    derived from it: CHECKING/SIGHT → DEBIT+CREDIT, CREDIT_LINE → CREDIT, PREPAID → PREPAID,
    SAVINGS/INVESTMENT/CASH → none. Two distinct refusals: `ACCOUNT_CANNOT_HAVE_CARD` (carries no
    cards at all) vs the new **`CARD_KIND_NOT_ALLOWED_FOR_ACCOUNT`**. The "never negative" rule lives
    in `MovementPolicy.assertWithinPrepaidBalance` (now keyed on `account.type === "PREPAID"` and
    reading the new `AccountContext.currentBalance`; an edit passes its own previous amount as the
    offset) and, for the outgoing leg, in `TransferPolicy` (whose context gained `currentBalance` +
    an `outgoingOffset` argument) — error `PREPAID_INSUFFICIENT_BALANCE`, reused with new wording.
    Topping up is an ordinary **traspaso** (spec 010) or an INCOME; a prepaid account never opens a
    `CreditStatement` (no CREDIT card ⇒ `resolveBillingEligibility` false). Also new:
    **`INVALID_INITIAL_BALANCE`** (a prepaid account can't start negative) and
    **`ACCOUNT_TYPE_CHANGE_NOT_ALLOWED`** (a `type` can never be converted to or from PREPAID —
    `BankAccount.applyUpdate`; `AccountTypeToggle` gained `disabledTypes`/`disabledReason` to mirror
    it). `createBankAccountSchema` gained refinements (no negative initial balance, no credit/billing
    settings, inline `cards[]` obey the matrix) and, since each `.refine()` wraps the schema in a
    `ZodEffects`, the PATCH shape now derives from a shared plain-object `bankAccountFieldsSchema`.
    Web: `CardForm` takes `accountType` and offers only the allowed kinds (its "saldo cargado"
    section is gone), `AccountVisualCard` shows the account's balance on every tile, `CardDetailPanel`
    lost its balance block and "Recargar". Seed: the prepaid card no longer hangs off the checking
    account — there's a **"Tenpo Prepago"** `PREPAID` account with two prepaid cards sharing its
    balance, movements with and without a card, and a top-up recorded as a real transfer.
    `docs/PENDING.md` lost its point 6 (the un-revertable card top-up), which this design removes.
  - **La cuenta de efectivo siempre existe (2026-08-15):** el efectivo es la única cuenta que existe
    la modele la app o no — los billetes en la billetera. Por eso **se crea junto con el usuario**
    (`RegisterHandler.createCashAccount`, nombre "Efectivo", CLP, saldo 0: se puede registrar un gasto
    en efectivo el día uno sin inventar una cuenta antes) y **la última no se puede eliminar**
    (`CASH_ACCOUNT_REQUIRED`, 409, en `RemoveAccountHandler` vía
    `BankAccountRepositoryPort.countByType`). Una SEGUNDA cuenta de efectivo (una caja en casa, otra
    billetera) sí se puede borrar: la garantía es que siempre quede una, no que el tipo sea intocable.
    La regla se decide en el contrato (`accounts.isDeletableAccount(type, cashAccountCount)`) para que
    la UI y el API digan lo mismo: `AccountEditPanel` no renderiza su danger zone y
    `AccountDetailRoute` oculta el botón, en vez de ofrecer una acción que va a fallar.
  - **Eliminar una cuenta, eligiendo qué se va con ella (2026-09-27):** antes, `DELETE /accounts/:id`
    borraba solo la fila: por cascada se iban tarjetas/topes/facturaciones/billing/wallet, y TODO lo
    demás quedaba huérfano (`SetNull`) — movimientos sin cuenta que seguían contando en los totales,
    la otra mitad de un traspaso con su saldo intacto, pagos de su facturación hechos desde otra cuenta
    sin devolver. Ahora `GET /accounts/:id/deletion-impact` (`accounts.accountDeletionImpactSchema`)
    cuenta, por grupo, lo que se puede ir con ella y qué devuelve a otras cuentas, y `DELETE` acepta un
    cuerpo opcional `accounts.removeAccountSchema` (`movements`/`installmentPlans`/`recurring`/
    `savingsEntries`, todo `false` por defecto = comportamiento anterior). **movements** = los propios,
    la OTRA pierna de cada traspaso y los pagos/prepagos de sus períodos hechos desde otras cuentas
    (`TransactionWriterRepositoryPort.listForAccountDeletion` +
    `CreditStatementRepositoryPort.paymentTransactionIdsFromOtherAccounts`), devolviendo a cada otra cuenta
    `reverseBalanceDelta`; **installmentPlans** = los de sus tarjetas o pagados desde ella, deshechos con la
    MISMA `loadPlanDeletionReversal` que eliminar un plan a mano (sin el guard `INSTALLMENT_PLAN_SETTLED`:
    la cuenta desaparece igual); **recurring**/**savingsEntries** = borrado simple. Las deudas nunca se
    borran, solo se desvinculan, y siempre se limpia `Debt.lastPayment*` que apunte a la cuenta
    (`clearLastPaymentForAccountWithTx`) — "deshacer pago" de una deuda pagada desde una cuenta eliminada
    antes fallaba. Un solo `bank-account/application/account-deletion.ts`
    (`loadAccountDeletionScope`, vía el provider `AccountDeletionScopeLoader`) alimenta la consulta y el
    comando, así lo prometido = lo hecho. Todo en UNA `$transaction`; **idempotencia (Principio VII,
    forma (a))**: `removeWithTx` borra la fila de la cuenta PRIMERO — un segundo intento concurrente
    espera el lock, no borra nada y revierte con `ACCOUNT_NOT_FOUND`, así nunca devuelve dos veces.
    `bank-account.module` importa además las hojas de `credit-statement`/`recurring-expense`/
    `savings-entry`/`debt`. Web: `DeleteAccountConfirm` (reemplaza las dos `ConfirmModal` duplicadas
    de `AccountEditPanel`/`AccountDetailRoute`) muestra solo los grupos no vacíos con su conteo y a quién
    devuelve, "movimientos" parte encendido, el resto apagado; la mutación invalida transacciones, cuotas,
    recurrentes, ahorros y deudas. i18n `accounts.deleteWith.*`. Limitación: los archivos S3 de los
    adjuntos de movimientos borrados no se eliminan del bucket (la fila sí, por cascada).
  - **Cargo financiero, techo de saldo y deuda en el patrimonio (2026-08-15):** tres huecos que
    encontró una revisión externa. (1) **`Transaction.financeCharge`**: un cobro del EMISOR sobre la
    cuenta de crédito (intereses del rotativo, comisión de mantención, seguro). Antes era IMPOSIBLE
    registrarlo — un `EXPENSE` en cuenta `CREDIT_CARD` exigía tarjeta y ningún plástico hace estos
    cargos —, así que el `carriedOverAmount` nunca podía cuadrar con la cartola. Reglas: EXPENSE, sin
    tarjeta (`CARD_NOT_ALLOWED` si viene una), solo suma al pool en cuenta `CREDIT_CARD`, y **la app
    nunca lo calcula**: se lee del estado de cuenta y se anota, que es lo que evita que este dominio
    invente tasas. `MovementPolicy.contribution` lo refleja para que un edit/delete revierta
    exactamente lo aportado; en la UI es un switch que oculta el campo de tarjeta. (2)
    **`BankAccount.balanceCeiling`** (nullable): la imagen espejo de `overdraftLimit` — CuentaRUT y
    las cuentas prepago tienen máximo regulatorio de saldo, y un ingreso que lo pasa es uno que el
    banco rechazaría (`BALANCE_CEILING_EXCEEDED`, `MovementPolicy.assertWithinCeiling`). Solo en
    SIGHT/PREPAID/SAVINGS y **solo se aplica si hay techo declarado**. (3) **El patrimonio neto resta
    deuda**: `netWorth(cuentas, deudas)` descuenta `creditUsed` y las `Debt` no liquidadas (las que me
    deben suman). **No** suma los planes de cuotas: un plan comprado con tarjeta ya está en los
    movimientos de su cuenta de crédito y contarlo otra vez sería doble. La serie diaria sigue siendo
    solo de saldos — no hay historial de deuda por día y mezclarlos no describiría nada. (4) Un
    **plan de cuotas con interés** carga la diferencia (cuotas − principal) como `financeCharge` sobre
    la cuenta de la tarjeta: el movimiento de compra solo lleva el precio, así que sin esto el cupo
    subestimaba la deuda comprometida. (5) Cupo único multi-moneda: el emisor real descuenta una
    compra en otra moneda del MISMO cupo; sin tipo de cambio la app mantiene los topes separados y
    **lo advierte en `CardDetailPanel`** en vez de mostrar un disponible que el banco no reconocería.
  - **Multi-país: PSP, CBU/CVU y alias (2026-08-15, specs/P3 del informe):** el catálogo deja de ser
    chileno. `InstitutionKind` gana **`PAYMENT_PROVIDER`** — mantiene cuentas de pago (dinero
    electrónico) sin ser banco y sin que su producto sea una tarjeta: es la figura de los **PSP**
    argentinos (CVU), las **SEDPE** colombianas, las **EEDE** peruanas y las **EMPE** paraguayas, mismo
    rol con cuatro nombres regulatorios. **`BankAccount.accountAlias`** guarda el alias de
    transferencia donde el mercado lo tiene (`mate.tango.mp`); null en el resto.
    **`packages/contracts/src/accounts/account-number.ts`**: `accountNumberFormat(alpha2)`,
    `usesAccountAlias`, **`isValidCbu`** (22 dígitos, dos bloques con dígito verificador propio —
    ponderaciones 7,1,3,9,7,1,3 y 3,9,7,1,3,9,7,1,3,9,7,1,3; el mismo validador sirve para CVU, que es
    el punto del esquema), `isValidAccountNumber` e `isValidAccountAlias`. **Permisivo por defecto**:
    un país sin formato conocido acepta cualquier número — igual que el catálogo de instituciones, no
    bloquear una cuenta real por no conocer su mercado. Chile queda como texto libre a propósito (no
    hay formato único ni dígito verificador). Web: `AccountForm` y `AccountCreateModal` ganan
    **selector de país** (antes `"CL"` fijo) que filtra las instituciones y cambia el rótulo a
    "CBU / CVU" + el campo Alias; cambiar de país limpia la institución elegida (pertenece a su país).
    `AccountEditPanel` **deriva** el país de la institución guardada (la cuenta no lo almacena).
    **La validación es de dos lados**: el agregado la impone en
    `BankAccount.assertAccountIdentifiers` (llamada desde create/update account, que resuelven el país
    vía `BankAccountRepositoryPort.institutionCountry` → `FinancialInstitutionLookupPort.countryAlpha2ById`)
    con errores **`INVALID_ACCOUNT_NUMBER`** / **`INVALID_ACCOUNT_ALIAS`**, y ambos formularios web
    bloquean el submit con la misma función del contrato — mostrar el error y guardar igual sería peor
    que no validar.
    Códigos: los emisores solo-crédito (TCEEM) **sí tienen código institucional CMF** — verificado en
    cada ficha: 689 COFISA, 707 Solventa/Cruz Verde, 708 Inversiones y Tarjetas, 288 Unicard/Unipay,
    2527 Matic Kard/sbpay. Solo FISO conserva llave `RUT-` porque su código no fue verificable. El
    seed **retira explícitamente** las llaves viejas (`RETIRED_ISSUER_KEYS`): re-llavear una entidad
    crea la fila nueva y deja huérfana la anterior.
    Seed AR: **retirado del seed al acotar el MVP a Chile** (2026-08-15) — los 9 bancos con su código
    de entidad BCRA, los 3 PSP keyed `PSP-<slug>` y las reglas de producto por mercado quedaron
    documentados en `docs/CATALOGO_REGIONAL.md`, junto con los tipos de identificación y los enlaces
    país↔moneda de los otros cinco países. **El código multi-país NO se tocó**: `accountNumberFormat`/
    `isValidCbu`/`usesAccountAlias`, `InstitutionKind.PAYMENT_PROVIDER`, la FK `Country` y el filtro
    `?country=` siguen ahí con sus tests. Lo que se redujo es la data sembrada.
  - **`CREDIT_LINE` → `CREDIT_CARD` + `overdraftLimit` (2026-08-15, breaking):** el enum nombraba mal
    justo el concepto que más se confunde. **`AccountType.CREDIT_CARD`** es la cuenta de tarjeta de
    crédito (deuda rotativa, facturación, pago mínimo). La **"línea de crédito"** que un banco da sobre
    una cuenta corriente es otra cosa — un **sobregiro**: no tiene tarjeta, ni estado de cuenta, ni
    movimientos propios; solo deja que el saldo baje de cero. Por eso es **columna
    `BankAccount.overdraftLimit`** (Decimal, default 0) y no un tipo de cuenta. Solo `CHECKING`/`SIGHT`
    pueden tenerlo (`accounts.allowsOverdraft` + refines del contrato + `assertOverdraft` en el
    agregado → **`OVERDRAFT_NOT_ALLOWED`**). `MovementPolicy.assertWithinOverdraft` rechaza el gasto que
    pasaría del piso (**`OVERDRAFT_LIMIT_EXCEEDED`**) **solo cuando hay línea configurada**: sin línea
    declarada la app no tiene base para rechazar un movimiento que de verdad ocurrió (el banco pudo
    permitirlo). Un edit se valida contra el saldo ANTES de su propio cargo previo, igual que prepago.
    Se pide al crear la cuenta (`AccountCreateModal`, "Más detalles · opcional", solo corriente/vista,
    2026-10-25) y al editarla (`AccountForm`). Ojo al leer: `"0"` significa _sin_ sobregiro, no "tiene uno de cero" — el primer refine que escribí
    trataba `"0"` como truthy y rompía la creación de cuentas prepago. El renombre tocó 58 archivos
    (incluidas las llaves i18n `accounts.type.*`); los Sync Impact Reports viejos de la constitución
    conservan el nombre anterior por ser historia.
  - **Cooperativas y emisores solo-crédito (2026-08-15):** el catálogo cubría únicamente el registro
    de prepago (TPEEM). Ahora también **TCEEM** (emisores no bancarios con licencia solo de tarjeta de
    crédito: Hites, sbpay/Matic Kard, Cruz Verde/Solventa, Unipay/Unicard, FISO, Inversiones y
    Tarjetas) y las **cooperativas de ahorro y crédito** (registro BCCOO), con `InstitutionKind`
    nuevo **`COOPERATIVE`** — ni banco ni emisora: capta ahorro de sus socios y presta. Productos por
    defecto: cooperativa → SAVINGS*/SIGHT/CREDIT_LINE; emisor solo-crédito → CREDIT_LINE. **Tres
    entidades tienen ambas licencias** (Tenpo 730, Inversiones LP 697, Tricard 699) y siguen siendo
    UNA fila con dos productos — el `kind` dice qué ES la entidad, `institution-account-type` qué
    vende. **`code` cuando no hay código institucional:** estas entidades no reciben transferencias,
    así que no tienen código de transferencia (solo Coopeuch, 672); para el resto la llave natural es
    su RUT con prefijo **`RUT-`**, que lo dice en voz alta en vez de inventar un código de regulador.
    Corrección de dato: **697 Inversiones LP S.A. es La Polar**, no "Lider Bci" (verificado contra los
    T&C de Tarjeta La Polar). Total CL: 46 instituciones, todas con productos catalogados.
  - **AGF / corredoras y el producto `INVESTMENT` (2026-08-15):** ninguna institución del catálogo
    declaraba `INVESTMENT`, así que el selector de institución de una cuenta de inversión salía
    vacío. Fintual SÍ estaba en la tabla, pero como `Fintual Prepago S.A.` (licencia TPEEM) con
    producto PREPAID — y la permisividad del filtro `?accountType=` solo rescata a la institución
    **sin** filas, no a la que declara otras. `InstitutionKind` nuevo **`FUND_MANAGER`**:
    administradora general de fondos / corredora — administra plata de terceros invertida en fondos
    o instrumentos, sin captar depósitos ni emitir medios de pago, así que su ÚNICO producto es
    `INVESTMENT`. Doce entidades CL (Fintual AGF, Racional, Vector, Renta 4, LarrainVial, Principal,
    Zurich, Toesca, Ameris, Sartor, Frontal Trust, Credicorp Capital), llaveadas **`AGF-<slug>`**:
    no reciben transferencias, no tienen código institucional y sus RUT no se verificaron ficha por
    ficha — mismo recurso honesto que los `PSP-<slug>` argentinos. **Los bancos ganan `INVESTMENT`
    en sus productos por defecto** (ESTABLISHED y STATE): el fondo mutuo se abre en la marca que el
    usuario conoce ("BCI"), no en su AGF filial, así que una AGF de banco NO es fila aparte.
    **Fintual queda con dos filas** (prepago y AGF) porque son dos personas jurídicas distintas; el
    filtro por producto hace que el selector nunca muestre las dos. Total CL: 58 instituciones.
    **Una licencia es un permiso, no un producto:** Fintual Prepago S.A. tiene la licencia TPEEM y
    **nunca emitió tarjetas** — la usa para engancharse al sistema de pagos y que la cuenta del
    usuario reciba transferencias a su propio nombre. Por eso su `kind` es **`PAYMENT_PROVIDER`**
    (cuenta de pago sin plástico, la misma figura de los PSP argentinos) y no `NON_BANK_ISSUER`, con
    el motivo escrito en su `notes`. El producto sigue siendo `PREPAID`: en este modelo ese tipo es
    la **cuenta de provisión de fondos** (saldo que no baja de cero, con techo), y la tarjeta es
    opcional — `MovementPolicy` nunca exige tarjeta en una cuenta PREPAID, así que una cuenta sin
    plástico funciona tal cual. Lo que el modelo NO distingue es "esta institución no emite
    tarjetas": la matriz `ALLOWED_CARD_KINDS` es por tipo de cuenta, así que la UI igual ofrece
    "añadir tarjeta" en una cuenta Fintual. Se deja así a propósito (un flag por institución
    envejece mal y el catálogo guía, nunca rechaza). Pendiente de nombre: `AccountType.PREPAID` se
    lee como "tarjeta prepago" cuando significa "cuenta de pago" — el mismo error que ya obligó a
    renombrar `CREDIT_LINE` → `CREDIT_CARD`.
  - **`InstallmentPlan.cardId` (2026-08-15):** un plan de cuotas registra con qué tarjeta se compró
    (FK nullable → `CardAccount`, **`onDelete: SetNull`** — borrar la tarjeta no puede borrar la deuda
    que creó). Opcional a propósito: un plan también puede ser un crédito bancario sin tarjeta detrás.
    Expuesto en el contrato (`installmentPlanSchema.cardId` + create/update), elegido en
    `InstallmentCreateModal` (selector de todas las tarjetas de todas las cuentas: el plan habla de la
    deuda, no de los movimientos de una cuenta). Esto habilita **"Cuotas activas"** en `CardDetailPanel`
    — el bloque que el rediseño de tarjetas había dejado fuera por no ser derivable: un plan cuenta
    como activo mientras le quede alguna cuota impaga.
  - **Marca vs. razón social + atributos de tarjeta (2026-08-15):** `FinancialInstitution.name` pasa a
    ser el **nombre comercial** (Copec Pay, Tenpo, BancoEstado, BCI) y la razón social registrada vive
    en **`legalName`**; los selectores etiquetan con `name` y **buscan por los tres** (name, legalName,
    brands) vía el nuevo `keywords` de `SearchableSelectOption` + `domains/reference/lib/institutionOption.ts`.
    Nuevo **`retailFacing`**: las entidades que solo venden a empresas (sucursales extranjeras, Pomelo
    como proveedor BaaS) siguen en el catálogo pero se ocultan de los selectores — `useInstitutions`
    pide siempre `?retailFacing=true`. Razones sociales verificadas contra los registros TPEEM/TCEEM de
    la CMF; los enlaces marca↔entidad salen de los T&C de cada producto (el registro no trae marcas).
    **`CardAccount`** gana cuatro columnas descriptivas que el modelo no podía expresar: `isVirtual`
    (un emisor entrega varias virtuales sobre el mismo saldo), `isAdditional` + `cardholderName` (la
    tarjeta emitida a otra persona: saber QUIÉN gastó es gran parte de lo que esta app agrega sobre la
    cartola del banco) y `network` (enum nuevo **`CardNetwork`**: VISA/MASTERCARD/AMEX/REDCOMPRA/OTHER).
    Todas opcionales y **descriptivas**: ninguna regla depende de ellas todavía. **Uso en la UI (2026-11-07):** el bloque "En qué se fue" del Panel (`SpendBreakdown`) tiene un selector Categoría · Cuenta · Titular (`expensesByCategory`/`expensesByAccount`/`expensesByHolder`, barras `RankedBars`; "Titular" solo si alguien además del dueño gastó con una adicional ese mes), el detalle del movimiento muestra el Titular de una adicional y `AccountVisualCard` imprime la red y el titular de la adicional (`accounts/lib/cardHolder.ts`'s `cardHolderOf`). `CardForm` las pide
    (switches + selector de red, el campo de titular solo aparece si la tarjeta es adicional) y
    `CardDetailPanel` las muestra como filas. Falta en el catálogo: el registro TCEEM completo
    (emisores de crédito no bancario) y las cooperativas.
  - **La tarjeta de crédito es su propia cuenta (2026-08-15, breaking, sin spec):** `ALLOWED_CARD_KINDS`
    pasa a **CHECKING/SIGHT/SAVINGS → DEBIT, CREDIT_LINE → CREDIT, PREPAID → PREPAID,
    INVESTMENT/CASH → ninguna**. Ya no existe la "tarjeta de crédito add-on" sobre una cuenta corriente
    o vista: el banco las vende juntas, pero la compra no saca plata de la cuenta — abre deuda rotativa
    con su propio estado de cuenta, ciclo y pago mínimo, así que vive en su cuenta `CREDIT_LINE`.
    Consecuencias: **solo** una `CREDIT_LINE` puede tener cupo/facturación (nuevo error
    **`CREDIT_SETTINGS_NOT_ALLOWED`**, refine en `createBankAccountSchema` + `assertCreditSettings` en el
    agregado), cambiar el `type` se rechaza si dejaría tarjetas huérfanas (`applyUpdate` revalida las
    tarjetas existentes contra la matriz), y `SAVINGS` gana tarjeta `DEBIT` (giro en cajero:
    BancoEstado, Coopeuch). `AddOnCardEligibility` pasó a **`NoCreditLineEligibility`** (la forma add-on
    ya no puede existir; la strategy lo dice en vez de testearlo). El seed modela las dos tarjetas de
    crédito bancarias como cuentas `CREDIT_LINE` propias ("Banco de Chile · Visa Crédito",
    "BancoEstado · Mastercard Crédito") y sus saldos de caja saltan los movimientos cargados a crédito.
    **Esto elimina la limitación documentada** de que no se podía registrar "un pago a esta tarjeta
    add-on" aparte del ingreso normal de la cuenta: ahora el pago de su facturación es un gasto común
    sobre la cuenta que paga. **Sin migración** (data de dev; `pnpm db:seed` la regenera): en producción
    habría que mover cada tarjeta CREDIT a una cuenta nueva con su cupo, facturaciones y movimientos.
    Pendiente y no modelado: `OVERDRAFT_LINE` (la línea de sobregiro real de una cuenta corriente), y
    `CREDIT_LINE` conserva un nombre que la describe mal.
  - **Cash vs. credit (2026-08-15, fix sin spec):** un movimiento cargado a una línea de crédito
    (cualquiera sobre una cuenta `CREDIT_LINE`, o hecho con una tarjeta `CREDIT` sobre cualquier
    cuenta) **no mueve `currentBalance`** — sube `creditUsed`, y la plata sale una sola vez, después,
    al pagar la facturación. La regla vive en `transaction/domain/balance-delta.ts`
    (**`cashDelta`/`reverseCashDelta`/`isChargedToCredit`**), la usan create/update/remove de
    movimientos, y su espejo en el frontend es `drawsOnCredit` (`projectedBalance.ts`). Esto corrigió tres defectos con una causa común: (1) la compra con tarjeta de
    crédito descontaba el saldo de la cuenta; (2) `POST /accounts/:id/credit-statements/:id/pay` creaba
    su EXPENSE **sin** descontar el saldo de la cuenta origen (rompía `currentBalance = initialBalance +
Σingresos − Σgastos`); (3) corregir el pago sí movía el saldo, sobre una base nunca debitada. Ahora
    pagar descuenta (`incrementBalanceWithTx` dentro del mismo `$transaction`) y `sync` también ajusta
    el saldo del origen cuando corrige el movimiento de pago. **Los saldos guardados con el
    comportamiento viejo no se migran** (data de dev; `pnpm db:seed` la regenera). Abierto y breaking:
    si `CHECKING`/`SIGHT` deberían seguir admitiendo una tarjeta `CREDIT` (una tarjeta de crédito es su
    propia cuenta, no un canal sobre el saldo de la corriente) — hoy la matriz lo permite.
  - **Cupos por moneda en la cuenta y cambio de tarjeta principal** (specs/039, 2026-11-01 —
    supersedes every "extra-currency limit on the primary card" rule above): the credit in a
    currency OTHER than the account's is the **account's**, table-domain **`account-credit-limit`**
    (`AccountCreditLimit`: `accountId`, `currency`, `limitAmount`, `usedInitial`,
    `@@unique([accountId, currency])`, `Cascade`; an entity of the `BankAccount` aggregate,
    `props.extraCreditLimits`, loaded/saved by its adapter through the new leaf
    `account-credit-limit.data.module.ts`). Its usage is derived, never stored: `usedInitial` + every
    charge of the account in that currency still owed (`STILL_OWED`, any card) − payments + the
    statements' `carriedOverOwed` (`transaction/application/credit-pool-usage.ts`:
    `creditPoolUsage`/`foreignCreditContext`; ports `sumsForAccountCurrency`/
    `sumsByAccountCurrency`). The **primary** uses 100% of every line and has **no** `CardLimit`
    rows (the aggregate drops any left by older data); an **additional** card's `CardLimit` rows are
    sub-limits, each in a currency the account has credit in (`CREDIT_POOL_CURRENCY_NOT_FOUND`) and
    never above it (`CARD_SUBLIMIT_EXCEEDS_ACCOUNT`, also when lowering/removing a line).
    `MovementPolicy.validate` takes a `ForeignCreditContext` (8th arg): on a credit card account a
    movement in another currency needs credit there, an EXPENSE (card or `financeCharge`) must fit
    it (`CARD_LIMIT_EXCEEDED`) and the card's sub-limit (`CARD_SUBLIMIT_EXCEEDED`), an INCOME pays it
    with or without a card, and it **never** contributes to the own-currency pool (closes a gap
    where a USD charge on a card without a USD limit added to the CLP pool). Foreign statement
    settlements (pay/prepay/correct/transfer) write their INCOME with **no card**
    (`assertSettlementCredit`; `CardLimitNotFoundError`/`settlementCardId` gone). Contract:
    `extraCreditLimits` on create/update account (update: present = replaces the set; a line that
    still owes answers `CREDIT_POOL_IN_USE`, 409), `creditPools[].usedInitial`, and for clients
    older than 039 a primary's foreign `limits` are written as account lines
    (`mergeExtraCreditLimits`) and `primary.limits` mirrors them read-only (`@deprecated`). **The
    primary card can change**: exactly one ACTIVE primary per account with credit cards (aggregate
    `changePrimary`/`assertCardUpdateKeepsPrimary`/`assertCardRemovable` + partial unique index
    `card-account_one_primary_per_account`); `POST /accounts/:id/cards/:cardId/make-primary`
    (form a, absolute state) and `POST …/replace-primary` (`replacePrimaryCardSchema`:
    `DEACTIVATE`|`DELETE` + `{cardId}` or `{newCard}`; form c, op `card.replacePrimary`; account row
    `findByIdForUpdateWithTx`; new card created additional then promoted; DELETE refused with history,
    `PRIMARY_CARD_HAS_HISTORY` via `TransactionSumsRepositoryPort.existsForCard` +
    `InstallmentPlanRepositoryPort.existsForCard`). PATCH `isActive:false` / DELETE of the active
    primary → `PRIMARY_CARD_REPLACEMENT_REQUIRED` (409); a primary already inactive stays editable so
    it can be repaired; reactivating a former primary leaves it additional. Errors
    `PRIMARY_CARD_INVALID_REPLACEMENT`, `CARD_NOT_PRIMARY`. The first credit card of an account that
    already has `creditLimit > 0` needn't send a limit. Template: format unchanged — the primary's
    extra-currency limit IS the account line (exported from `creditPools`). Migration
    `20261101232030_account_credit_limits` (expand: line = primary's limit + Σ additional limits per
    currency, `usedInitial` summed, ids via `pg_temp.credit_limit_uuid_v7()`; primaries' rows kept for
    the old code during the deploy — contraction in `docs/PENDING.md`). Web: `ExtraCurrencyLimits`
    edits the account (`AccountForm`/`AccountEditPanel`/`AccountCreateModal` send `extraCreditLimits`);
    `CardForm` shows "Usa el 100% del cupo de la cuenta" on the primary (an amount only when the account
    has none) and limits an additional's sub-limits to `creditPools` currencies and amounts;
    `CardDetailPanel` shows the account lines on the primary and "Marcar como principal" on an active
    additional; `ReplacePrimaryPanel` (existing card or new one) opens when the primary is saved
    inactive or deleted (desktop accordion and `CardDetailSurface`); `PrimaryCardNotice` (cards
    section) for accounts whose credit cards have no active primary (`accounts.needsPrimaryCard`);
    `TransactionFormPanel` offers only the account's credit currencies on a credit card account.
    i18n `accounts.primary.*`, `accounts.pools.*`, `errors.PRIMARY_CARD_*`/`CARD_NOT_PRIMARY`/
    `CREDIT_POOL_*`. Base: `fix/inactive-cards` (deactivated cards out of the pickers, `CARD_INACTIVE`).
  - **installment-plan / installment-payment** (specs/013, 2026-08-22): un plan de cuotas es una
    compra que se paga en cuotas fijas, y **pagar una cuota registra un gasto real**. Columnas nuevas:
    `installment-plan` gana `category` (texto libre, mismo repertorio que los movimientos; de ahí sale
    el ícono de la fila, vía `shared/lib/categoryIcons` + `shared/ui/category-icon`, promovidos desde
    `domains/transactions`) y `paymentAccountId` (`SetNull`, la cuenta que prellena cada pago);
    `installment-payment` gana `paidAmount`, `carriedOverAmount` y `transactionId` (`SetNull`: borrar
    el movimiento no puede borrar la cuota). **`POST /installments/:id/payments/:seq/pay` ahora lleva
    cuerpo** (`payInstallmentSchema`: `fromAccountId`, `amount`, `chargedAmount`, `paidAt`) y, en un
    solo `prisma.$transaction`, crea el EXPENSE, baja el `currentBalance` de la cuenta, marca la cuota
    con lo realmente pagado y aplica el arrastre; `unpay` es su espejo exacto. **El calendario nunca
    se reescribe**: lo que el pago no cubre pasa a la **siguiente cuota impaga por número de cuota**
    como `carriedOverAmount` (mismo mecanismo que `CreditStatement.carriedOverAmount`), y el excedente
    se resta de las siguientes en cadena sin que lo adeudado quede negativo; un pago mayor a lo que el
    plan entero adeuda se rechaza (`PAYMENT_EXCEEDS_REMAINING`). **La última cuota impaga no tiene
    sucesora**, así que un pago corto ahí NO la liquida: conserva su abono, sigue pagable por el
    remanente y el plan queda `PARTIALLY_PAID` (activo). La aritmética vive en
    `domain/installment-carry-over.ts` (pura, sólo `@finance/money`). **Un plan con tarjeta CREDIT no
    genera movimiento** (`generatesMovementOnPay` en el contrato): esa deuda ya está en la facturación
    de su cuenta de crédito, y esos planes ni siquiera admiten `paymentAccountId`
    (`InstallmentPlan.assertPaymentAccountAllowed` → `INSTALLMENT_CARD_IS_CREDIT`). **Dos monedas, cero
    conversión**: si la cuenta está en otra moneda, `amount` (moneda del plan, define el arrastre) y
    `chargedAmount` (moneda de la cuenta, es el monto del gasto) se declaran por separado y no se
    comparan — falta el segundo ⇒ `PAYMENT_CURRENCY_AMBIGUOUS`. **El movimiento que respalda una cuota
    es de sólo lectura en Movimientos**: `transaction`'s update/remove preguntan por
    `InstallmentPaymentLookupPort.isLinkedToPayment` y responden **`TRANSACTION_LINKED_TO_INSTALLMENT`**
    (409); el panel de detalle del movimiento lo explica y enlaza a Cuotas en vez de sólo deshabilitar
    los botones. **Eliminar un plan revierte todo su historial** (`RemoveInstallmentPlanHandler` con
    `persist()` transaccional): borra sus gastos, restituye el saldo por cuenta y libera el cupo del
    cargo financiero; la confirmación declara ese impacto antes de actuar con el `deletionImpact` que
    **sólo la consulta de detalle** (`GET /installments/:id`) trae — la lista responde `null`, y ambas
    cifras salen de la misma `planDeletionReversal`, que es lo que impide que lo prometido y lo
    ocurrido difieran. Otros errores nuevos: `INSTALLMENT_PAYMENT_ALREADY_PAID` (lo que frena el doble
    clic), `INSTALLMENT_PAYMENT_ACCOUNT_REQUIRED`, `INVALID_PAYMENT_AMOUNT`,
    `INSTALLMENT_PAYMENT_FROM_CREDIT_ACCOUNT` (pagar deuda con deuda). Web: la lista pasa a **una fila
    por plan** (`InstallmentPlanTable` / `InstallmentPlanList`, elegidas por el ancho del CONTENEDOR)
    con cuatro KPIs por moneda, y detalle/pago/crear/editar son **paneles laterales**
    (`InstallmentDetailPanel`, `PayInstallmentPanel`, `InstallmentFormPanel` — este último con
    `ImmutableFieldsNotice` en edición y `SchedulePreview` al crear). La previsualización llama a la
    **misma `equalPrincipalSchedule`** que el agregado (`lib/schedulePreview.ts`), que es la única
    forma honesta de que coincidan al centavo. `InstallmentCreateModal` fue retirado.
    Amendment (facturación real de planes CREDIT, specs/014, 2026-08-22): lo de arriba —
    "pagar una cuota registra un gasto real", el arrastre cuota-a-cuota, `generatesMovementOnPay`
    ocultando el botón de pago — sigue intacto, pero **solo para un plan que no es CREDIT**. Un plan
    con tarjeta CREDIT dejó de ser un calendario aislado del dinero: al crearlo,
    `create-installment-plan.handler.ts` registra un movimiento de compra por `totalPrincipal`
    (`cardId` + `installmentPlanId`, misma `$transaction` que el plan) que consume el cupo completo
    ese mismo día, como hace el emisor real — y por llevar `installmentPlanId` ese movimiento queda
    **excluido** de `netForStatement`/`netForPeriod` (`prisma-transaction-sums.repository.ts`): lo
    que una facturación cobra es únicamente lo que el calendario tenga vencido, nunca la compra
    entera. Columna nueva **`InstallmentPayment.creditStatementId`** (FK nullable → `CreditStatement`,
    `SetNull`) — imprescindible porque las facturaciones se generan perezosamente
    (`closeIfDue`: sin consumo no hay período), así que derivar "facturada" por fecha dejaría huecos;
    la selección (`installment-plan/domain/installment-billing.ts`, función pura) es
    `dueDate <= closedAt AND creditStatementId IS NULL`, idempotente por construcción. Tres estados
    por cuota (`installments.installmentPaymentStatus`): `SCHEDULED → BILLED → PAID`, los dos saltos
    los decide el cierre/pago del período, nunca el usuario — **pagar o deshacer una cuota suelta de
    un plan CREDIT se rechaza en el servidor** (`INSTALLMENT_CARD_IS_CREDIT`, ampliado a
    `pay-installment.handler.ts` y `unpay-installment.handler.ts`), no solo se oculta en la UI.
    **Liquidar una facturación —pago total o parcial— marca pagadas todas sus cuotas**
    (`PayCreditStatementHandler` llama `settleForStatementWithTx` en su misma transacción cruzada):
    el faltante ya viajó como `carriedOverAmount` al período siguiente, así que dejar además la cuota
    impaga contaría la misma deuda dos veces — "liquidada" se decide por `paidAt !== null`, nunca por
    el nombre del estado. **El arrastre por faltante vive en dos niveles según el tipo de plan**: entre
    facturaciones para un plan CREDIT (`CreditStatement.carriedOverAmount`, el mecanismo de siempre),
    entre cuotas para cualquier otro plan (`InstallmentPayment.carriedOverAmount`, sin cambios) — para
    un plan CREDIT esta última columna queda siempre en `"0"`. Dos invariantes nuevas en el agregado:
    `applyUpdate` congela `cardId` desde la primera cuota facturada (**`INSTALLMENT_PLAN_BILLED`**) y
    `assertDeletable` rechaza borrar un plan con una cuota en un período **liquidado**
    (**`INSTALLMENT_PLAN_SETTLED`**) — más estrecho que el freeze de edición, porque deshacer un
    período apenas PENDING no toca dinero real. `TRANSACTION_LINKED_TO_INSTALLMENT` se amplió: ya no
    depende solo de `InstallmentPaymentLookupPort.isLinkedToPayment` (que solo conoce el movimiento de
    una cuota _pagada_), sino también de `Transaction.installmentPlanId !== null` directamente — única
    forma de proteger el movimiento de _compra_, que nunca aparece en esa tabla.
    **`CreditStatement.totalFor(linkedAmount, instalmentAmount = "0")`** gana un tercer sumando; el
    desglose de la facturación se compone en `credit-statement` desde DOS fuentes disjuntas — el
    puerto de `transaction` (compras) y el de `installment-plan` (cuotas facturadas, vía
    `billedInstallmentsForStatement` → `installment-payment`) — nunca en `transaction`, que ya no sabe
    nada de cuotas. `billingWarning` (`NO_BILLING_DAY`/`CURRENCY_MISMATCH`/`CARD_REMOVED`) se deriva en
    `plan-dto.mapper.ts` consultando la cuenta real de la tarjeta; `CARD_REMOVED` es una heurística
    (`cardId === null` pero el plan ya facturó alguna cuota — la única huella que deja el `SetNull` de
    la FK al borrar la tarjeta). **Hallazgo no previsto en el diseño original**: una cuenta cuya única
    actividad es un plan en cuotas nunca facturaba nada, porque el movimiento de compra deliberadamente
    no enlaza a ningún período y sin otro movimiento `findOrCreateOpenStatement` nunca se llama —
    `closeIfDue` ahora siembra un período desde el calendario (`seedPeriodFromSchedule`) cuando no hay
    uno abierto pero sí cuotas pendientes. Prerrequisito estructural resuelto: `installment-plan` no
    tenía `*.data.module.ts`; se extrajo (imports solo `InstallmentPaymentDataModule`) para que
    `credit-statement` dependa de la hoja y el grafo siga acíclico — `bank-account`, `card-account` y
    `credit-statement` ahora componen ese puerto exactamente como ya hacía `bank-account` con
    `card-account`/`billing-settings`. Web: `InstallmentDetailPanel` no ofrece pago/deshacer para un
    plan CREDIT, distingue visualmente el estado `BILLED`, y una cuota saldada por una facturación
    pagada en parte lo dice explícito con enlace a la cuenta (en vez de un "pagada" liso);
    `InstallmentFormPanel` congela la tarjeta dentro del mismo aviso de campos inmutables una vez
    facturada la primera cuota; la lista muestra "N facturada · M por facturar" solo cuando
    `billedCount > 0`. Sin migración: `db:push` + `db:seed` regenera los datos de desarrollo bajo el
    modelo nuevo.
    Amendment (un plan con tarjeta de crédito nunca está "Vencido", 2026-09-27): su cuota no se paga
    sola — la cobra la facturación —, así que `installments.planStatus` recibe
    `creditCard: {nextBilled}` y, con la fecha ya pasada, devuelve **`TO_BILL`** ("Por facturar") o
    **`BILLED`** ("Facturada", si la cuota ya está en un período) en vez de `OVERDUE`. Ojo: pagar la
    tarjeta con un traspaso baja el cupo pero NO marca cuotas pagadas (solo lo hace liquidar una
    facturación); las de los planes importados de Zapatos/Zapatillas/Cepillo se marcaron a mano.
  - **transaction** (specs/005, 007; folder `domains/transaction`): income/expense linked to a `BankAccount` and (optionally) a `Card`. Rules in `transaction/domain/movement-policy.ts` + its command handlers (contract requires `bankAccountId` on create + refine `INCOME ⇒ no card`): INCOME → no card; EXPENSE on CASH → no card; EXPENSE on **CREDIT_LINE → card required** (must belong); EXPENSE on other non-cash accounts → card optional. **Whenever the card used is CREDIT-kind** (on a CREDIT_LINE account, or any other account that's grown one), the amount is checked against **both** the account's shared pool (persisted `creditUsed` + amount ≤ `creditLimit`, error `CARD_LIMIT_EXCEEDED`) **and**, if the card has its own `CardLimit` for that currency, that narrower (still derived) sub-limit too (`sumsForCard`, error `CARD_SUBLIMIT_EXCEEDED`). Creating/editing/deleting a transaction that draws on the shared pool mutates `BankAccount.creditUsed` directly (`BankAccountRepositoryPort.incrementCreditUsedWithTx`, called inside the movement's own `$transaction`) — edits/deletes revert the transaction's old contribution before applying the new one, including when the transaction moves to a different account (see accounts' billing-period amendment above for the linked-transaction/paid-statement exception). Full CRUD from both the Movements view and the Account view (shared `TransactionTable` with edit/delete, plus a `TransactionDetailModal` read-only view opened by clicking a row). Filter query supports `bankAccountId` + `cardId` (bank→card). Error codes: `CARD_REQUIRED`, `CARD_NOT_ALLOWED`, `CARD_ACCOUNT_MISMATCH`, `CARD_LIMIT_EXCEEDED`, `CARD_SUBLIMIT_EXCEEDED`.
    Amendment (paginated list + aggregates endpoint, 2026-08-05): `GET /transactions` is
    **keyset-paginated** and its response shape is now **`{ items, nextCursor }`** (was a bare
    array). `limit` (≤100) + an opaque base64 `cursor` over `(occurredAt desc, id desc)` —
    keyset, not offset, because rows are created/deleted while the user scrolls;
    `TRANSACTION_PAGE_SIZE = 20` in `@finance/contracts` is what the UI requests. **Omitting
    `limit` still returns every match** (`nextCursor: null`), which is what the dashboard's
    month-scoped aggregation relies on. A cursor the API didn't issue throws `INVALID_CURSOR`
    (never silently restarts — that would loop a paginating client). Cursor encode/decode lives
    in `transaction/application/queries/transaction-cursor.ts`; `toListFilter`
    (`transaction-list-filter.ts`) is shared by both read handlers so a page and its summary
    can't describe different sets. New **`GET /transactions/summary`** (declared BEFORE `:id` in
    the Facade, or Nest would match it as an id) returns `{ total, currencyTotals[], categories[] }`
    for the WHOLE filtered set, aggregated in Postgres (`count` + `groupBy(currency,type)` +
    `distinct category`) — the KPI strip, the "N movimientos" count, the category-filter options,
    the create-modal's category combobox and the profile's monthly-movement count all read from
    it, because deriving them from loaded pages yields wrong numbers. New `category` filter
    (case-insensitive `contains`) replaced the old client-side `clientFilter`, which could only
    ever search already-fetched rows; `clientFilter`/`uniqueCategories`/`summarizeByCurrency`
    were deleted from `transactionMetrics.ts` (replaced by `toCurrencyKpis`, which only derives
    the net balance from the API's totals). Web: `useTransactions` keeps returning a plain array
    (via `select: page => page.items`) for the unpaginated consumers, plus new
    `useInfiniteTransactions` (TanStack `useInfiniteQuery`) and `useTransactionsSummary`; both
    scrolling views (`TransactionsRoute` and the account detail's Movimientos tab) load more
    automatically through `shared/ui/infinite-scroll-sentinel.tsx` (IntersectionObserver,
    200px rootMargin, re-armed on each landed page so a short page on a tall screen doesn't
    stall the list).
    Amendment (transfers + attachments, specs/010, 2026-08-11): **a transfer between two of the
    user's own accounts is NOT a new `TransactionType`** — it is **two ordinary rows** (an `EXPENSE`
    on the source + an `INCOME` on the destination) sharing a new column
    **`Transaction.transferGroupId`** (`@@index`), so each account sees its own leg as a normal
    movement and balance deltas / keyset pagination / filters keep working untouched. The contract
    exposes `transferGroupId` on `transactionSchema` plus helpers `isTransfer`/`transferSide`, and the
    pair shapes `createTransferSchema`/`updateTransferSchema`/`transferSchema` (`{transferGroupId,
outgoing, incoming}`). Rules in `transaction/domain/transfer-policy.ts`: two DIFFERENT accounts,
    both the user's (`TRANSFER_ACCOUNT_NOT_FOUND`), destination never `CREDIT_LINE`
    (`TRANSFER_TO_CREDIT_ACCOUNT` — settling a credit line is a statement payment), never a `cardId`
    (`CARD_NOT_ALLOWED`) nor a `creditStatementId`, both amounts positive; the two currencies are each
    account's own and are **never compared** (the web may SUGGEST the other side from the recorded rate, specs/030; the domain never does). Endpoints
    `POST/GET/PATCH/DELETE /transactions/transfers[/:groupId]`, declared **before `:id`** in the
    Facade; `DELETE /transactions/:id` on one leg deletes the PAIR, `PATCH /transactions/:id` on one
    leg answers **409 `TRANSFER_EDIT_AS_PAIR`**. Writes go through
    `saveTransferPair`/`updateTransferPair`/`removeTransferPair`, each ONE `prisma.$transaction`
    covering both rows and every affected balance delta (`netDeltas` collapses per-account deltas, so
    moving a transfer to a third account adjusts three balances correctly).
    **Critical invariant:** since the type enum didn't change, no existing sum excludes a transfer by
    itself — the exclusion lives in the single named predicate **`EXCLUDE_TRANSFERS`**
    (`transaction/application/queries/transaction-list-filter.ts`), applied to
    `GET /transactions/summary`'s `currencyTotals` and `categories` (NOT to `total`, nor to the list:
    both legs are real rows each account must see), and mirrored on the web by `excludeTransfers`
    (`domains/dashboard/lib/metrics.ts`, used by `monthFlow` + `expensesByCategory`). **Any new
    income/expense aggregate must apply it.**
    Amendment (movement provenance, 2026-09-05): answers "quiero ver de dónde viene un
    movimiento" — `Transaction` gains **`debtId`** (nullable FK → `Debt`, `onDelete: SetNull`),
    set by `RegisterDebtPaymentHandler`/`SettleDebtHandler` the same way `installmentPlanId` is
    set by their `installment-plan` counterparts. A new contract helper,
    **`transactions.sourceOf(t)`**, derives WHERE a movement came from purely from fields already
    on the row (never stored on its own, so it can't drift): `TRANSFER` (`transferGroupId` set) →
    `INSTALLMENT_INTEREST` (`installmentPlanId` + `financeCharge`) → `INSTALLMENT`
    (`installmentPlanId` alone) → `FINANCE_CHARGE` (`financeCharge` with no plan — an issuer
    charge on the account itself) → `DEBT` (`debtId`) → `MANUAL` (none of the above — also covers
    anything from `import`, which sets no marker of its own). Web:
    `TransactionDetailPanel` gained an "Origen" row (a `Badge` for the kind, plus a "Ver
    plan"/"Ver deuda" link to `/installments`/`/debts` when the source names one) — deliberately
    NOT added to `TransactionTable`'s row or to `GET /transactions/summary`, both of which stay
    unchanged; this is a single-movement detail concern. No migration (`db push`).
    Amendment (`STATEMENT_PAYMENT` closes the one gap this left open, with a real deep link,
    2026-09-12): a statement payment (`CreditStatement.paidTransactionId`) previously had no
    `sourceOf` case. Resolved WITHOUT `transaction`'s own adapter ever querying `credit-statement`
    (Constitution VI: one adapter per table) via a new narrow **`CreditStatementLookupPort`**
    (`credit-statement/domain/ports/credit-statement-lookup.port.ts`, `paymentInfoFor(transactionIds)`
    → `Map<transactionId, {statementId, accountId}>`) — same shape as `InstallmentPaymentLookupPort`,
    implemented by the SAME `PrismaCreditStatementRepository` bound to a second token and exported
    from `credit-statement.data.module.ts` (already imported by `transaction.module.ts`, so no new
    module edge). It reads Prisma's own reverse relation of `CreditStatement.paidTransactionId`
    (`@unique`, so at most one row per transaction) — a relation that already existed in the schema,
    just never queried from `transaction`'s side. `ListTransactionsQueryHandler`/
    `GetTransactionQueryHandler` call it ONCE per page (batched over that page's transaction ids,
    not per row) and overlay the result onto `Transaction.paidStatementId`/`paidStatementAccountId` —
    two new nullable contract fields, both null for every other movement (contributing purchases
    included: `sourceOf` doesn't need them). `sourceOf` derives `STATEMENT_PAYMENT` from those two
    fields directly (no more category string matching). `TransactionDetailPanel`'s "Ver facturación"
    link is a REAL deep link, `to="/accounts/:accountId?tab=billing&statement=:statementId"` — same
    query-param convention `InstallmentDetailPanel`'s own "ver facturación" link already established
    — unlike "Ver plan"/"Ver deuda", which stay coarse (`/installments`, `/debts`) because neither
    `installmentPlanId` nor `debtId` carries an account to deep-link into. No migration (`db push`);
    the underlying relation and its data already existed, only reading it is new.
    Amendment (paying a credit card is internal flow, 2026-09-27): **a transfer MAY now land on a
    `CREDIT_CARD` account** — that is paying the card. `TransferPolicy` no longer refuses it
    (`TRANSFER_TO_CREDIT_ACCOUNT` and its i18n key are gone); `balance-delta.ts`'s
    `transferLegDelta`/`reverseTransferLegDelta` decide each leg's effect: on a credit card account the
    leg moves the POOL (`LegDelta.pool` → `incrementCreditUsedWithTx`; INCOME lowers it, EXPENSE — a
    cash advance — raises it), anywhere else the cash balance. `netDeltas` nets per (account, target).
    Such a leg joins the account's OPEN period in its currency (`application/transfer-legs.ts`,
    `saveTransferPairWithTx` now persists `creditStatementId`), exactly like any other movement there,
    so period totals and the pool keep agreeing. Create/update/remove transfer (and removing one leg via
    `DELETE /transactions/:id`) all use it; the template planner too (`effectOf` + `statementCurrency`
    on transfer writes), and so does account deletion's partner-leg reversal. **Totals:** money moving
    between the user's own accounts is neither income nor spending, and paying the card is not spending
    (its purchases already were) — `excludeInternalFlows(internalCategoryIds)`
    (`transaction-list-filter.ts`, extends `EXCLUDE_TRANSFERS`) drops transfers, prepayments
    (`prepaymentStatementId`), spec-028 settlements (`settlesStatementId`) and statement payments
    (their `STATEMENT_PAYMENT`/`CARD_PREPAYMENT` system category) from `GET /transactions/summary`'s
    totals and categories; the web mirror is the contract's **`transactions.isInternalFlow(t)`**
    (`transferGroupId`/`paidStatementId`/`prepaymentStatementId`/`settlesStatementId`), used by the
    dashboard's `excludeTransfers`. `TransferFields` offers credit card accounts as a destination.
    **Net worth:** `dashboard/lib/metrics.ts`'s `netWorth` counted a debt's full `principal` even when
    partly paid — it now uses the PENDING amount (`debts/lib/debtMetrics`'s `leftAmount`), and the
    Cuentas `AccountsSummary` folds the same pending debts in (new "Deudas" figure,
    `accounts.overview.debts`), relabelled "Patrimonio neto" so both screens show one number. **Amendment (2026-10-07):** they still
    disagreed — Cuentas converted other currencies (static `shared/lib/fx` rates) into its hero and
    folded USD debts in, while the Panel didn't, and the Panel counted a credit card account's own
    `currentBalance`. Now ONE function, `accounts/lib/netWorth.ts`'s **`netWorthByCurrency`**
    (assets via `accountAssets`, − `creditUsed`, ± pending debts; one net per currency, never
    converted, primary first), feeds the Panel's hero + chips (`netWorth`/`secondaryTotals`) and
    Cuentas' hero, chips and its Activos / Deuda tarjetas / Deudas breakdown (primary currency
    only, so they add up to the hero). `accounts.overview.netWorthHint` says "otras monedas sin
    convertir". **The Panel's chart is that same net worth**, not a sum of balances: it used
    to add up each primary account's `balanceSeries` (no card debt, no debts, a credit card
    account's own balance counted, future-dated movements reversed out of today), so its last
    point never matched the hero. `dashboard/lib/metrics.ts`'s **`netWorthSeries(netNow, txs,
now)`** walks back `SERIES_DAYS` (30) from the hero: a day's point is the hero minus every
    primary-currency movement after that day ended and up to now (an income raised net worth, an
    expense — a card purchase included — lowered it), skipping internal flows
    (`transactions.isInternalFlow`) and debt payments (`debtId`: cash and debt move together);
    today's point IS the hero. `DashboardPage` fetches those movements (`seriesStart(now)` → now)
    and passes them to `netWorth(list, debts, {txs, now})`; the API's `balanceSeries` is no longer
    read by the Panel.
  - **transaction-attachment** (specs/010, domain 22): `TransactionAttachment` (table
    `transaction-attachment`) = a receipt/voucher file on a movement — `storageKey` (`@unique`,
    `u/<userId>/t/<txId>/<attachmentId>-<slug>`, derived from the id so two files named alike
    coexist), `fileName`, `contentType`, `sizeBytes`, FKs to `User` and `Transaction` (both
    `onDelete: Cascade`). Its own aggregate (it is uploaded/deleted without the movement changing)
    with the four layers and its own Facade `GET/POST /transactions/:id/attachments`,
    `GET .../:attachmentId/url`, `DELETE .../:attachmentId`. Upload goes **through the API**
    (`FileInterceptor`, memory storage, 5 MB `limits.fileSize`, mimetype `fileFilter`);
    `AttachmentPolicy` validates the declared type against `ATTACHMENT_CONTENT_TYPES`
    (jpeg/png/webp/pdf) **and the file's magic bytes** (what stops an executable renamed to `.pdf`),
    after checking the movement is the user's through the `transaction` domain's own port (404, never
    403). Reading is a **5-minute signed URL** — the API never proxies bytes. Bytes live behind
    **`ObjectStoragePort`** (`put`/`getSignedUrl`/`delete`/`isConfigured`) with
    `S3ObjectStorageAdapter` (`@aws-sdk/client-s3` + `s3-request-presigner`, endpoint configurable
    for AWS/MinIO/R2/Backblaze); **with no bucket/credentials the feature is INERT** —
    `isConfigured()` false ⇒ `503 ATTACHMENTS_UNAVAILABLE` on upload/url/delete while LIST keeps
    working, so the panel always renders (`docs/PENDING.md`). Deleting removes the row first and the
    object AFTER the transaction; a failed remote delete is logged with its key, never rolled back.
    Web: `AttachmentsSection` + `useAttachments`, with **deferred upload** — files chosen while
    creating a movement are held in memory (validated locally by type and size) and uploaded as soon
    as `POST /transactions` returns an id; one that fails stays listed with **Reintentar**.
  - **recurring-expense**: `RecurringExpense` (subscriptions/rent/periodic payments) — `frequency` (`RecurrenceFrequency`: WEEKLY/MONTHLY/YEARLY), `interval`, `anchorDate`, optional `bankAccountId`/`category`, `active`. The contract exposes a computed `nextDueAt` (anchor stepped forward by frequency × interval). CRUD at `/recurring`.
    Amendment (optional `cardId`, 2026-09-06): a series gains **`cardId`** (nullable FK →
    `CardAccount`, `onDelete: SetNull`) — the card it's paid with, when it isn't a plain
    transfer out of `bankAccountId`. Purely informational, same spirit as `Debt.paymentAccountId`:
    nothing here moves real money or generates a movement automatically. Ownership-verified on
    create/update via `CardAccountRepositoryPort.existsForUser` (mirrors `bankAccountId`'s own
    `BankAccountLookupPort.accountOwned` check) — `CARD_NOT_FOUND` if it isn't the caller's own;
    not cross-checked against `bankAccountId` (a card always belongs to SOME account, but this
    field doesn't enforce it's the one selected here). Web: `RecurringFormPanel` shows the card
    picker only once an account is chosen and that account actually carries a card, right after
    the "Cuenta" row, defaulting to "Cuenta propia" (paid straight out of the account). The form's
    own Activo/Pausado chip was removed — a new series always starts active, and pausing/resuming
    an existing one already has its own dedicated flow (`RecurringPauseModal`), so the form never
    duplicated it.
    Amendment (a series can END, and movements link to it, 2026-09-26): **`endDate`** (nullable) =
    the LAST occurrence, inclusive — "Spotify del 01-01-2026 al 01-04-2026" is anchor 01-01 +
    endDate 01-04. The contract adds a derived **`status`** — `FINISHED` once the next occurrence
    would fall after `endDate`, `PAUSED` while `active` is false, `ACTIVE` otherwise (finished wins
    over paused) — computed in `RecurringExpense.status(today)`, never stored, so a series ends by
    itself when its date passes; **`nextDueAt` is `null` for a FINISHED series** (there is no next
    one). `RECURRING_END_BEFORE_START` (400) on create/update; PATCH `endDate: null` reopens it.
    Every "is it running" check reads `status === "ACTIVE"`, never `active` alone (totals,
    `activeOnly`, `isOverdue`, the dashboard's upcoming payments). **Linking payments**: `POST/PATCH
/transactions` accept `recurringExpenseId` (ownership-verified via
    `RecurringExpenseRepositoryPort.findOne`, `RECURRING_NOT_FOUND`; PATCH `null` unlinks) — the
    first path that writes `Transaction.recurringExpenseId` besides the seed, so a series' "historial
    de ocurrencias" (`GET /transactions?recurringExpenseId=`) finally fills from real use;
    `transactions.sourceOf` already returned `RECURRING` (now labelled, with a "Ver recurrente"
    link). Web: `RecurringFormPanel` gains "Último pago (si terminó)"; `RecurringRoute` lists a
    **Finalizados** group (dimmed, no pause action, "último pago el …"); `RecurringDetailPanel`
    shows Finalizado + the last payment; `TransactionFormPanel` gains a "Recurrente" picker
    (income/expense only; finished series stay pickable — their past payments are what gets
    linked). The template (specs/027) gains Recurrentes `Referencia` + `Último pago` and a
    Movimientos `Recurrente` column naming the series a movement pays. Not done on purpose: warning
    about missing occurrences ("esperaba 4, hay 3").
    Amendment (a series records itself, 2027-01-01): **`autoRecord`** (default false; the
    migration turned it ON for every existing series that can record itself, from the day it ran and
    with no past movements; the form's switch is ON for a new one) makes `RecurringExpenseCron` →
    `RecordDueRecurringExpensesCommand` (`scope: "system"`) record each due date as an EXPENSE, through
    a user-scoped `CreateTransactionCommand` (every movement rule applies; no custom-field defaults)
    carrying the internal `recurringDay`. Once per date: `claimOccurrenceWithTx` (conditional UPDATE on
    **`autoRecordedThrough`**, the last day taken care of) runs in the movement's own transaction, so a
    deleted one doesn't come back. Never a backlog: creating, switching on, resuming, reopening or
    changing the dates restarts at today (`RecurringExpense.applyUpdate`), and `save()` writes that column
    only then (`recordingRestarted`). A due date with a movement already linked by hand closer to it than
    to its neighbours (`paymentWindow`) is only marked as done. A failure keeps its code in
    **`autoRecordError`** (shown in the app) and is retried on the next run. Needs an account in the
    series' currency, or a card on a credit card account (`recurring.autoRecordProblem` in contracts,
    `RECURRING_AUTO_ACCOUNT_REQUIRED`/`RECURRING_AUTO_CURRENCY_MISMATCH`/`CARD_REQUIRED`). Movements are
    dated 12:00 UTC of the day. Dates come from `recurring.occurrenceAt` (API and web calendar): counted
    from the anchor and clamped to the month's end (the 31st → Feb 28 → Mar 31). `PATCH` takes
    `bankAccountId`/`cardId` `null` to unlink. The pause modal lost its date (it was never saved). The
    import template doesn't carry `autoRecord`: "Reemplazar todo" leaves every series off. Migration
    `20270101120000_recurring_auto_record`.
  - **"Recurrentes" is called "Gastos fijos" in the UI** (2026-10-11; en "Fixed expenses"): every
    label, the nav, the import template's sheet ("Gastos fijos") and its Movimientos column ("Gasto
    fijo"). Code, routes (`/recurring`), the table-domain (`recurring-expense`) and i18n KEYS keep
    "recurring". `templateSpec.ts`'s `LEGACY_SHEET_NAMES`/`LEGACY_COLUMN_NAMES` keep reading a template
    downloaded before the rename ("Recurrentes"/"Recurrente", "Recurring").
  - **First-steps guide** (2026-10-11): three steps — an account other than cash, any movement,
    anything pinned to the wallet (`accounts/lib/onboarding.ts`'s `firstStepsDone`/`nextFirstStep`,
    read by `hooks/useFirstSteps`). `FirstStepsCard` ticks each step off and gives the current one its
    button: on the Panel "Crear mi primera cuenta" goes to `/accounts?nueva=1` (opens
    `AccountCreateModal` on arrival, then drops the parameter), "Registrar un movimiento" opens the
    Panel's own `TransactionCreateModal`, "Armar mi cartera" opens the wallet editor (`WalletCards`'
    `editorRef`). It stays until all three are done or "Ocultar guía"; either way it is closed ON THE ACCOUNT —
    `User.onboardingClosedAt` (migration `20261011065831_onboarding_closed`), `POST
/auth/me/onboarding/close` (idempotent, keeps the first date), `CurrentUser.onboardingClosed` —
    so it never shows again on any device, nor after undoing a step; Cuentas shows it only while the account step is pending.
    i18n `accounts.onboarding.*`.
  - **debt** (person-to-person debts, "Deudas"): `Debt` gains **`paymentAccountId`** (nullable FK → `BankAccount`, `onDelete: SetNull`) — the payment panel's DEFAULT suggestion for which account a payment moves on. Ownership-verified before persisting (create/update, via the lightweight `BankAccountLookupPort.accountOwned`, same pattern `recurring-expense` uses) — `AccountNotFoundError` if the id isn't the caller's own. `null`/absent is valid (a debt need not name one). Web: `DebtFormPanel` has a "Cuenta asociada" row (`SearchableSelect`, explicit "Sin cuenta" `""` option); `DebtDetailPanel` shows the linked account's name/type/institution/number when set.
    Amendment (settle/register-payment move real money, 2026-09-05): answers "¿No genera
    movimiento marcarla como pagada?" — **`POST /debts/:id/settle` and `/register-payment` now
    require a body** (`payDebtSchema`: `{accountId, paidAt?}`, both endpoints) and each creates a
    real `Transaction` + moves the account's `currentBalance`, exactly like `installment-plan`'s
    own pay endpoint: an **INCOME** on an `OWED_TO_YOU` debt (someone paid you back), an
    **EXPENSE** on `YOU_OWE` (you paid). The amount is never sent by the client — it's derived
    server-side from the debt's own schedule (`Debt.nextInstallmentAmount()` for
    `register-payment`, one instalment's worth; `Debt.pendingAmount()` for `settle`, everything
    still owed — covers both a single-payment debt and the last instalment of one in cuotas,
    which the frontend already routes to `settle` instead of `register-payment`). Three new
    bookkeeping columns — **`lastPaymentTransactionId`/`lastPaymentAccountId`/`lastPaymentAmount`**
    (plain strings/Decimal, deliberately NOT FKs: the pointed-at account/transaction may later be
    deleted, and the record should survive that) — record exactly what a payment moved, so
    **`undoPayment`/`unsettle` reverse it**: they delete the `Transaction` and move the balance
    back by the same amount, opposite direction. A debt paid before this amendment existed has
    nothing recorded (`Debt.undoPayment()`/`unsettle()` return `null` then) — only the
    counter/date moves, same as before; this is what makes the feature backward-compatible with
    already-seeded/production data with no migration needed beyond `db push`. Two new domain
    errors: **`DEBT_PAYMENT_CURRENCY_MISMATCH`** (this app has no FX conversion — the account's
    currency must equal the debt's own) and **`DEBT_PAYMENT_FROM_CREDIT_ACCOUNT`** (settling debt
    with debt makes no sense — mirrors `installment-plan`'s own
    `INSTALLMENT_PAYMENT_FROM_CREDIT_ACCOUNT`). Movement-policy checks
    (`assertWithinPrepaidBalance`/`assertWithinOverdraft`/`assertWithinCeiling`) apply exactly as
    they do to any other movement. Web: `DebtPayPanel`'s account selector — previously
    documented as "local UI state only, never sent to the API" — is now genuinely required and
    filtered to eligible accounts (`currency === debt.currency && type !== "CREDIT_CARD"`), and
    its choice IS what `confirmPay` sends as `accountId`; `DebtsRoute.openPay`'s default now only
    ever offers an eligible account (`debt.paymentAccountId` first, falling back to the first
    eligible one) instead of the previous simple currency-matching heuristic; the four
    money-moving mutations now also invalidate `["accounts"]`/`["transactions"]`, not just
    `["debts"]`.
    Amendment (title/notes split, 2026-09-06): the old single `notes` column did double duty as
    both the debt's short label (what every list/detail view actually displayed as its name) and a
    free-text note — there was nothing to fuse, it was the ONE field the model ever had. Split into
    **`title`** (the hero field, what `DebtTable`/`DebtList`/`DebtPayPanel`/`DebtDetailPanel`'s
    heading now read) and a genuine **`notes`** (free-text observación, same pairing a movement's
    own description + observación already has) — `DebtFormPanel` gained a `FormTextareaField` for
    it, and `DebtDetailPanel`'s existing "Notas" row — which used to just repeat the title
    redundantly — now shows the real thing. No migration: dev data only, `db push` dropped the old
    column and added both new ones.
    Amendment (pay any amount + "cerrar sin pago", 2026-10-12): **a payment takes the amount that
    really arrived** — `payDebtSchema.amount` (optional, `register-payment` only; omitted = the rest of
    the current instalment, `Debt.nextInstallmentAmount()`). New column **`Debt.paidAmount`**
    (nullable): what was actually paid; the pending amount is the sum of the instalments
    (`totalAmount()`) less it, so paying 21.663 on a 21.664 instalment keeps $1 pending, which the
    next payment suggests. `paidInstallments` is now DERIVED (the instalments `paidAmount` fully
    covers), the debt auto-settles once nothing is pending, an overpayment counts toward the next
    instalments but never past the total (`DEBT_PAYMENT_EXCEEDS_PENDING`), `INVALID_PAYMENT_AMOUNT`
    for ≤ 0, and an edit can't ask for less than what was paid (`DEBT_TOTAL_BELOW_PAID`). A row
    written before the column (null) derives it from the counter (the whole debt when settled by a
    recorded payment) — no backfill, and the previous code can still run beside it during a deploy.
    `undoPayment`/`unsettle` take back exactly `lastPaymentAmount` (without a record, only down to the
    previous instalment boundary). **"Cerrar sin pago"**: new **`Debt.writtenOffAt`** + `POST
/debts/:id/write-off` / `/reinstate` (`WriteOffDebtCommand`, no money moves, form (a): a repeat
    answers `DEBT_WRITTEN_OFF`/`DEBT_NOT_WRITTEN_OFF`); a settled debt can't be written off. While
    written off, payments/settle answer `DEBT_WRITTEN_OFF`; what was paid stays. Web: `isOpen`
    (`debtMetrics`) = neither settled nor written off — net worth, upcoming payments, the KPI strip,
    `leftAmount` and overdue all use it; `DebtPayPanel` has an editable amount (says what stays
    pending or that it's too much) and the route always calls `register-payment` with it (`settle`
    stays in the API, the app no longer calls it); `DebtDetailPanel` gains "Dar por perdida" /
    "Marcar como condonada" (by direction, with a `ConfirmModal` naming the amount) and "Reactivar",
    shows what was given up and an instalment paid in part as "Parcial" (what is still missing, "de" its amount, "Pagado X" under it); the uncovered ones of a debt closed unpaid read "No se pagará"/"Condonada", and the table bar follows the money (`paidPercent`), labels "2/3 · parcial" and strikes through what was given up; the
    status filter gains "Cerradas sin pago". The template importer accepts any amount ≤ pending on a
    debt payment (was `IMPORT_PAYMENT_AMOUNT_MISMATCH`). Migration
    `20261012120000_debt_partial_payments_write_off`. i18n `debts.writeOff.*`,
    `debts.pay.amount{Hint,Short,TooHigh}`. Not done: writing off from the template, and undoing more
    than the last payment with its money.
    Amendment (the debt's date and the payment's date, 2026-12-12): `Debt.openedAt` (the day it was contracted) and `paidAt` on `register-payment`/`settle` already existed in the API, but the form always sent `openedAt: now` and the pay panel never sent `paidAt`. Now `DebtFormPanel` has "Fecha de la deuda" (local day, never future, edit too) and `DebtPayPanel` "Fecha del pago" (today by default = no `paidAt`; another day = its local start), `Debt.settle()`/`registerPayment()` take that date as `settledAt` (the movement was already dated by it), the detail panel shows "Fecha de la deuda" and "Pagada el". Local-day helpers in `debts/lib/debtDates.ts`. No migration.
    Amendment (list for tablet and phone, grouped by person, 2026-12-17): `DebtList` (the narrow-container form, below `TABLE_ROW_MIN_WIDTH`) folds the OPEN debts of one person in the same direction and currency into ONE line with their total, opened as an accordion to each debt (`lib/debtGroups.ts`'s `groupDebts`: name ignores case/accents, a settled or closed-unpaid debt never groups, a group sits where its first member sat, a person with one debt is a plain row; collapsed by default; the header is a real button with `aria-expanded`). A row has two forms by the LIST's own width (`DEBT_LIST_WIDE_MIN_WIDTH` 520): a tablet gets Avance/Pendiente/Vence columns, a phone stacks the amount over the due date with the instalments' progress as a hairline. Overdue reads in `text-warning` (list and table; red stays "you owe"). `DebtKpiStrip` on a phone drops the net and the share note and ends in a 48px "N vencidos · Ver vencidas" row (`onShowOverdue` sets the Vencidas filter; from `sm` it is the same chip, now pressable); the filters' switch takes the full row below `sm`. The desktop table is unchanged except its Vence cell never wraps. i18n `debts.group.*`, `debts.list.{installments,singlePayment}`, `debts.due.overdue`, `debts.summary.viewOverdue` (`debts.list.meta*` removed). Frontend only.
    Amendment (the loan's own movement, 2027-01-01): `POST /debts` takes **`movementAccountId`**
    (create only; its own choice in the form, independent from `paymentAccountId`; same currency, not a
    credit card): it also records, in the same transaction and dated `openedAt`, an
    EXPENSE (`OWED_TO_YOU`, you lent) or an INCOME (`YOU_OWE`, you received) with `debtId`, and moves the
    balance. Form (c), op `debt.create`; the `Idempotency-Key` is mandatory only with `movementAccountId`.
    It is not a payment: `lastPayment*`/`paidAmount` stay untouched, and `debts.isDebtPayment(direction,
type)` tells the two apart (the template exports the loan on Movimientos, payments on Pagos de
    deudas). Editing or deleting the debt doesn't touch it.
  - **savings-goal / savings-entry** (specs/018, 2026-09-07, "Ahorros con progreso real"):
    `SavingsGoal` gains **`notes`** and a two-state lifecycle — **`closedAt`** (`null` = abierta) +
    **`closeDestination`** (`SavingsGoalCloseDestination`: `WITHDRAW_TO_ACCOUNT`/`FREE_SAVINGS`/
    `TRANSFER_TO_GOAL`), plus reversal bookkeeping mirroring `Debt.lastPayment*` exactly: plain
    (non-FK) `closeAccountId`/`closeTransactionId`/`closeAmount` — only ever populated for
    `WITHDRAW_TO_ACCOUNT`, what "reabrir" needs to reverse the real money it moved — and
    `closeTargetGoalId` (also plain, `TRANSFER_TO_GOAL` only, display-only: "traspasado a «{meta}»").
    `SavingsEntry` gains **`bankAccountId`** (real FK → `BankAccount`, `onDelete: SetNull` — an
    aporte survives its source account's deletion, just loses the reference) and **`transactionId`**
    (plain, the real `Transaction.id` it created, for edit/delete to reverse without an inverse
    query). `Transaction` gains **`savingsEntryId`** (`@unique`, 1:1 — the EXPENSE a contribution
    generates on its source account) and **`savingsGoalId`** (the INCOME a "retirar a cuenta" close
    generates); `transactions.sourceOf()` gains matching `SAVINGS`/`SAVINGS_WITHDRAWAL` cases. **A
    contribution moves real money**: `CreateSavingsEntryHandler` (idempotent, `savingsEntry.create`)
    creates the EXPENSE and decrements the source account's balance inside one transaction, checked
    against the same `MovementPolicy` rules (prepaid/overdraft/ceiling) every other movement uses —
    deliberately NOT a new, stricter "insufficient balance" rule (an account with no overdraft
    configured can go negative on an aporte exactly like any other expense today).
    `UpdateSavingsEntryHandler`/`RemoveSavingsEntryHandler` are now idempotent too
    (`savingsEntry.update`/`.remove`) and reverse the old movement before applying the new one (or
    reverse and stop, on delete). **Closing a goal** (`POST /savings/goals/:id/close`, idempotent,
    only when `isSavingsGoalCloseable` — cumplida or vencida, same check client- and server-side) —
    `WITHDRAW_TO_ACCOUNT` creates a real INCOME for the goal's full `savedAmount` and is reversed
    exactly by **`POST /savings/goals/:id/reopen`**; `FREE_SAVINGS`/`TRANSFER_TO_GOAL` only bulk-
    reassign `SavingsEntry.savingsGoalId` (`reassignGoalWithTx`) with no money movement, and —
    documented, deliberate limitation — reopening does **not** undo that reassignment. An entry
    belonging to a currently-closed goal is frozen (`SAVINGS_GOAL_CLOSED` on edit/delete), same
    "freeze after an event" shape as `InstallmentPlan.applyUpdate`'s billed-field guard; a goal's
    `currency` locks (`SAVINGS_GOAL_CURRENCY_LOCKED`) once it has any real aporte. **`savedAmount`/
    `pace` are always derived, never declared**: `pace` averages the real aportes of the last 3
    complete calendar months (or since the goal's own creation if younger, minimum 1 month —
    `savings-goal/domain/savings-pace.ts`), composed via
    `SavingsEntryRepositoryPort.sumsByGoal` in one shared `savings-goal-dto.mapper.ts` so list/get/
    close/reopen can never disagree (same role `credit-statement`'s own `statement-dto.mapper.ts`
    plays). New **`GET /savings/summary`** (same role as `GET /transactions/summary`) aggregates
    `totalSaved`/`freeSavingsTotal`/`pace`/`missing` across every OPEN goal (closed ones count
    toward none of it, but keep their full aporte history — nothing is ever deleted on close). New
    leaf **`SavingsGoalDataModule`** (a preexisting structural gap — `savings-goal` was the only
    domain this feature touches with no `*.data.module.ts` of its own — now closed so
    `bank-account`/`transaction` can be composed the same way `debt` already does). Web:
    `SavingsRoute` rewritten — total card + stacked bar, "En curso"/"Fuera de plazo"/"Cumplidas"
    groups, a collapsible "Metas cerradas" block, an "Ahorro libre" section, and four side panels
    (`SavingsGoalDetailPanel`, `SavingsGoalFormPanel`, `SavingsEntryFormPanel`,
    `SavingsGoalClosePanel`). A goal's icon/color is 100% deterministic from a hash of its own id
    (`goalVisual.ts`, no column, no user choice — same spirit `accountVisuals.ts` has for accounts).
    State classification/grouping/projection/needed-monthly-aporte are pure frontend logic
    (`savingsMetrics.ts`) over the primitives the API exposes, same split `recurringMetrics.ts`
    already uses for its own domain. No new libraries.
  - **reference tables** (`country`, `currency`, `country-currency`, `country-identifier-type`, `financial-institution`, `institution-account-type` — one domain each since the one-table-one-domain amendment; global read-only, authed but not user-scoped): `Country` (table `country`, ISO 3166-1 `alpha2`/`alpha3`/`numeric` unique + name), `FinancialInstitution` (table `financial-institution`, **banks + non-bank card issuers** via `kind` `InstitutionKind` BANK/NON_BANK_ISSUER/COOPERATIVE/PAYMENT_PROVIDER/FUND_MANAGER; `code` = SBIF/CMF or código institucional `@@unique([countryId,code])`, `name`, `category` `BankCategory?` ESTABLISHED/FOREIGN_BRANCH/STATE (banks only — unused at runtime, kept for grouping the picker as the catalogue grows past Chile), `brands String[]`, `notes`, FK→Country; **`rut` was dropped** — `code` is the identifier), `Currency` (table `currency`, **ISO 4217** `code` unique + `numeric` + name), and `CountryCurrency` join (`isPrimary`). Endpoints `GET /countries`, `GET /institutions?country=CL&kind=BANK&accountType=PREPAID`, `GET /currencies` (ordered by name). Seeded idempotently in `prisma/seed.ts` (`seedReferenceData`), **acotado al MVP** (`docs/MVP.md`): **1 país (CL)**, 58 instituciones chilenas (18 bancos + 15 emisores prepago + 6 emisores solo-crédito + 7 cooperativas + 12 AGF) y **3 monedas: CLP, USD y CLF (la UF)**. El seed además **borra** países, monedas e instituciones fuera de esa lista, para que una base sembrada antes converja al catálogo del MVP. El modelo sigue siendo multi-país (FK, filtro `?country=`, formatos de número de cuenta); lo acotado es la data. El catálogo argentino retirado y las reglas por mercado están en `docs/CATALOGO_REGIONAL.md`.
    **`InstitutionAccountType`** (table `institution-account-type`, join `institutionId` + `type`
    `AccountType` + `isPrimary`, `@@unique([institutionId,type])`, `onDelete: Cascade`) = **which
    account products an institution actually offers** — Tenpo sells PREPAID today and may sell
    CHECKING tomorrow, a foreign branch sells only CHECKING. Deliberately NOT derived from
    `kind`/`category`, which say what the entity IS (regulation), not what it SELLS; a join table
    rather than a scalar `AccountType[]` because the relation carries attributes of its own
    (`isPrimary` = flagship, ordering only). Exposed as **`Institution.accountTypes`** (flagship
    first) and as the filter `?accountType=`, which is **PERMISSIVE**: an institution with NO rows
    means "not catalogued yet", so it passes every filter and shows up for every account type — a
    reference catalogue always lags reality and a missing row must never hide a real bank. There is
    **no write-side validation**: the filter guides the picker, it never rejects `POST /accounts`.
    The API composes it through `InstitutionAccountTypeRepositoryPort` (`listByInstitutions` +
    `catalogueFor`, which returns `{offering, catalogued}` — "doesn't declare it" and "declares
    nothing" are different answers), never a Prisma `include`. Seed defaults are per bank category
    (ESTABLISHED → CHECKING/SIGHT/SAVINGS/CREDIT_LINE, FOREIGN_BRANCH → CHECKING, STATE → SIGHT
    first for BancoEstado's CuentaRUT) plus per-code overrides, and the seed `deleteMany`s what a
    tuned list no longer contains. Web: `useInstitutions(country, kind, accountType)` — both
    `AccountCreateModal` and `AccountForm` pass the selected type, drop a picked institution only
    when it is KNOWN not to offer the new type (empty catalogue ⇒ kept), and `AccountForm` keeps an
    already-saved institution selectable even if it no longer offers that product.
    `accounts.institutionKindForAccountType` (the older BANK-only heuristic) still runs alongside it.
    **`accountType` (the zod enum) now lives in `packages/contracts/src/common/account-type.ts`** and
    is re-exported from `accounts`: `reference` needs it and `accounts` already imports `reference`,
    so a shared module is what avoids the cycle (same move as `identifierTypeSchema`). Call sites unchanged. **`BankAccount.institutionId`** FK → `FinancialInstitution` (the "institution" selector; scalar `institution` text mirrors its name for display; relation field is `financialInstitution`); web forms use `useInstitutions`/`useCurrencies` selects (`apps/web`'s `domains/reference` — the FRONTEND keeps one reference module; only the backend is split per table).
  - **import** (spreadsheet import into one account, 2026-09-26; table-less, writes through
    `transaction`'s writer port): the sidebar's **"Importar"** section (`/import`,
    `domains/import/routes/ImportRoute`) lists the user's active accounts; picking one opens
    `domains/import/components/ImportMovementsPanel` for it (every account type, credit card
    included). (It started as a button in the account detail's Movimientos section; moved to its
    own section 2026-09-26.) **The file is read in the browser**:
    `.xlsx` via the new **`read-excel-file`** dependency (web only, `import()`-ed on demand so it's
    its own ~66 KB chunk), `.csv` via our own parser (`lib/importParsing.ts`'s `parseCsv`:
    delimiter sniffed — Chilean exports use `;` — quotes, and `lib/readSpreadsheet.ts` re-reads as
    Windows-1252 when UTF-8 yields replacement chars, since many banks export Latin-1). The old
    binary `.xls` is NOT supported (decision: no SheetJS; the npm build is abandoned with high
    advisories that would fail `pnpm audit`). Nothing assumes a layout: `detectHeaderRow` picks the
    row (of the first 30) naming the most known columns — below the bank's preamble — and
    `guessRoles` assigns each column a role (`date`/`description`/`amount` signed/`debit`/`credit`/
    `ignore`) by header keyword (normalized, accents stripped; `saldo`/`balance` are forced to
    `ignore` so a running balance is never taken for the amount), then by content for what's left.
    The panel is a **"mirror sheet"** (design B of the 5 explored on the canvas, 2026-09-26): the
    user's own spreadsheet is drawn as-is in a near-full-screen surface, a role chip above each column,
    ignored columns dimmed, a broken row highlighted with its bad cell wavy-underlined, an
    unrecognised category/card flagged in its cell, sheet tabs along the bottom edge, and the
    ready/with-problems counts + Import button in the header — the grid IS the preview. The user sees and can change every guess (header row select + one role select per column with
    sample values, an "invertir signo" switch for a signed amount column) with a **live preview**
    (`buildRows`: day-first dates incl. Excel date cells and serials, Chilean `1.234.567`/`1.234,56`/
    `(123)`/trailing-minus amounts; a date cell with no digits — "Total" — is furniture, skipped
    silently; a row that looks like a movement but can't be read is listed as an issue and left out).
    **API**: `POST /import/transactions` was rewritten — body is now `{ bankAccountId, rows[] }`
    (`imports.importTransactionsRequestSchema`, ≤ `IMPORT_MAX_ROWS` = 2000, positive amounts, the
    account's own currency; per-row `bankAccountId`/`currency` are gone), **idempotent**
    (`Idempotency-Key`, operation `import.transactions`) and **applied like hand-made movements**:
    `import/domain/import-plan.ts`'s pure `planImport` runs `MovementPolicy.validate` row by row over
    a RUNNING copy of the account context (so a prepaid balance / overdraft floor / credit limit is
    enforced on the cumulative total, not per row), charges a credit card account's expenses to its
    **primary CREDIT card** (a statement doesn't name the plastic) and flags which rows draw on the
    pool. A rule violation fails the WHOLE import with the rule's own code and `field: "rows.<i>"`
    (`ImportRowRejectedError`) — the web maps it back to the file's line ("Fila 12 del archivo: …").
    `ImportTransactionsHandler` writes everything in one `$transaction`: a bulk
    `TransactionWriterRepositoryPort.createManyWithTx` (replaced the old non-transactional
    `createMany`; `TransactionPlan` gained `cardId`/`creditStatementId`) + ONE
    `incrementBalanceWithTx` + ONE `incrementCreditUsedWithTx` + the idempotency mark; pool-drawing
    rows link to the account's open billing period (`findOrCreateOpenForAccount`). The old
    `ImportBatch`/`ImportTransactionsRepositoryPort`/`PrismaImportRepository` were removed. **No
    duplicate detection, by decision**: re-importing the same file later imports it again (two
    identical coffees are real); the panel warns that an initial balance already including these
    movements would count them twice.
    Amendment (every movement field is mappable, 2026-09-26): a column can be ANY field a
    hand-made movement carries — `type` (a "Cargo/Abono", "D/C", "+/-" column that decides the sign of
    an always-positive amount, `parseType`; unreadable ⇒ issue `invalidType`), `category`, `card`,
    `observation`, `emisor`, `receptor`, `lugar`, `financeCharge` (a yes/no column; honoured only on a
    credit card account) — each guessed by header keyword like the rest. The file's words are
    resolved in the browser by the pure `lib/resolveRows.ts`: a category by name against the
    catalogue in es AND en plus its code (`matchCategory`: exact, then containment), never a system
    one and never one of the other movement type (`reference.isCategorySelectable`); a card by its
    last four digits against the account's own cards (`matchCard`); plus user-chosen **defaults**
    (category, card) for rows that don't carry the value or whose value isn't recognised. The
    preview shows the resolved category/card per row and how many categories matched. API:
    `importRowSchema` gained `observation`/`emisor`/`receptor`/`lugar`/`cardId`/`financeCharge`;
    `planImport` now takes the account's cards (`ImportCard`: kind, `isPrimary`, its own `CardLimit`
    in the account currency and its cycle usage via `sumsForCard` — `ImportModule` binds
    `PrismaTransactionRepository` for it, the same class, not a second adapter) and keeps a running
    usage per card, so an additional card with its own sub-limit stays out of the shared pool and is
    capped by its own limit across rows (`CARD_SUBLIMIT_EXCEEDED`); a `cardId` that isn't the
    account's answers `CARD_ACCOUNT_MISMATCH` for that row. `TransactionPlan` gained
    `emisor`/`receptor`/`lugar`.
    Amendment (the fik template, specs/027, 2026-09-26): for migrating a whole personal
    spreadsheet — not just one account's statement — `/import` also offers an official **template**
    (card "Plantilla fik": download / upload). It is generated **in the browser** with the new
    **`exceljs`** dependency (web only, `import()`-ed on demand; the API never returns localized
    text, and the file is all labels), personalized with the user's ACTIVE accounts, their cards
    (`"<account> · ····last4"`) and the selectable categories in dropdowns on a Reference sheet,
    plus a `veryHidden` `_fik` sheet carrying `TEMPLATE_VERSION`. Nine data sheets —
    Movimientos, Traspasos, Deudas, Pagos de deudas, Cuotas, Pagos de cuotas, Recurrentes, Metas,
    Aportes — come EMPTY (examples live on Instrucciones so none gets imported by mistake). One spec,
    `domains/import/lib/templateSpec.ts`, drives both `buildTemplate` and `readTemplate` (which
    recognises sheets/headers in es AND en); `resolveTemplate` turns names into ids and reports
    local issues per sheet/row. Contract: `imports.templateImportRequestSchema` (every row carries
    its Excel `row`; ≤ `TEMPLATE_IMPORT_MAX_ROWS` = 5000; `balanceModes[]`). API: `POST
/import/template/preview` (200, writes NOTHING — returns counts, per-account effect and EVERY
    issue `{code, sheet, row}`) and `POST /import/template` (idempotent, operation
    `import.template`, all-or-nothing, a failure answers the rule's own code with `field:
"<sheet>.<row>"`). The pure `import/domain/template-plan.ts`'s `planTemplateImport` builds each
    record with its aggregate's own `planCreation`, applies payments with the aggregate's methods
    (`Debt.registerPayment`, `InstallmentPlan.payInstallment`), and validates every money effect with
    `MovementPolicy`/`TransferPolicy` on a timeline per account (date → sheet → row).
    `ImportTemplateHandler` writes in FK order in one `$transaction` (60 s timeout): debts, plans,
    goals + savings entries, recurring → movements in bulk (links filled in) → debt/plan payment
    state → each account's net effect. Rules the template adds: a debt creates NO movement (its
    disbursement is an ordinary row in Movimientos); a debt payment is one whole instalment
    (INCOME if owed to me, EXPENSE if I owe); a non-credit plan payment is a real EXPENSE with
    carry-over; a **credit-card plan's paid instalment moves no money, is never billed and frees
    its share of the pool** (`listUnbilledDueForPlans` now also requires `paidAt: null`); its
    purchase is NOT limit-checked (same as creating a plan by hand). **Balance mode per account**
    (`INCLUDED` default / `ADD`): with `INCLUDED` ("my balance already includes this history") the
    net goes to `BankAccountRepositoryPort.adjustOpeningWithTx` (moves `initialBalance`/
    `creditUsedInitial`) so today's balance doesn't change, and the rules replay from the opening
    balance; the replay does not interleave movements already in the app (documented limitation).
    No duplicate detection between two uploads (the panel warns). New codes `IMPORT_*`
    (`ACCOUNT_INACTIVE`, `CURRENCY_MISMATCH`, `DUPLICATE_REF`, `UNKNOWN_REF`, `TOO_MANY_PAYMENTS`,
    `INVALID_SEQUENCE`, `PAYMENT_BEFORE_START`, `PAYMENT_AMOUNT_MISMATCH`, `PLAN_PAYMENT_FIELDS`).
    Also: the API's JSON body limit is now **5 MB** (`infra/http/body-limit.ts`'s
    `useJsonBodyLimit`, called from `main.ts` — an e2e building its own app must call it too);
    Express's 100 KB default already refused a 2.000-row statement.
    Amendment (column descriptions + foreign-currency card limits, 2026-09-26): every template
    column carries a description (`import.template.columnHelp.<sheet>.<column>`, es/en, enforced by
    a test) — listed on Instrucciones ("Qué va en cada columna", with required/optional) and set as
    each header's Excel note. Movimientos gains an optional **`Moneda`** column (empty = the
    account's currency): another currency is only accepted on a credit card account whose card —
    explicit, or the primary — has its own `CardLimit` in it (`TemplateCard.otherLimits`, loaded
    with its usage); both the charge AND the payment go against that limit, never the pool, and
    usage is tracked per (card, currency); anything else answers `IMPORT_CURRENCY_MISMATCH`. This
    rests on a **`MovementPolicy` change**: an INCOME may now carry a card, but ONLY on a
    `CREDIT_CARD` account, through a CREDIT card with its own limit in the movement's currency —
    it pays that limit (e.g. the USD one of a CLP card) and contributes "0" to the pool; anything
    else still answers `CARD_NOT_ALLOWED`. The contract's blanket "income cannot be linked to a
    card" refine was removed from `create/updateTransactionSchema` (the domain is the side that
    knows the account and the card's limits). Not done: the web movement form still hides the card
    field on an income, so such a payment is only reachable through the template or the API.
    Amendment (pre-filled template, 2026-10-07): "Descargar plantilla" opens
    `DownloadTemplateDialog` — **Vacía** (as before) or **Con mis datos actuales**. The latter
    fetches every account/movement/debt/plan/recurring/goal/entry and `lib/templateData.ts`'s
    `existingRows` writes them on their sheets (Movimientos only takes MANUAL/RECURRING/
    FINANCE_CHARGE movements; transfer pairs → Traspasos; debt payments = movements with
    `debtId`; refs generated D1/C1/R1/M1; plan interest left blank, the DTO has no rate). Each
    such row carries the record's id in a last **"ID fik"** column
    (`import.template.existingId.*`), and `parseTemplateSheets` **skips any row with one**, so
    uploading the file again imports only rows added below. Limitation: a new payment row for a
    debt/plan that already exists can't reference it (its row is skipped → `unknownRef`); those
    payments are recorded in the app.
    Amendment (one account's own choices, 2026-11-07): tapping an account in `/import` opens
    `AccountImportPanel` (a Modal) with the same ways in as the template card, for that account:
    **Descargar plantilla** (`DownloadTemplateDialog` with `accountName`: empty, or "con los datos de
    esta cuenta" — `lib/accountScope.ts`'s `scopeExistingData` keeps its movements + both legs of its
    transfers, its statements, and the debts/plans/fixed expenses/contributions it pays or names,
    then `scopeExistingRows` keeps only its row on Cuentas and its cards), **Subir plantilla**
    (`TemplateImportPanel`) and **Importar cartola del banco** (`ImportMovementsPanel`, as before).
    A file with one account's DATA carries `account` + its id in the hidden `_fik` marker
    (`buildTemplate`'s `scopeAccountId`, `SCOPE_MARKER`); `readTemplateFile`/`templateScope` read it
    and `TemplateImportPanel` then allows only "Agregar" (REPLACE disabled,
    `import.template.ui.scopedNoReplace`), wherever the file is uploaded — replacing everything
    from one account's file would delete the rest. i18n `import.accountPanel.*`,
    `import.template.content.accountPrefilled.*`.
    Amendment (Cuentas and Importar as two panes, 2026-12-20): both screens now follow the master-detail
    pattern of Perfil/Soporte/Ayuda, decided by the page's OWN width (`useElementWidth`):
    `ACCOUNTS_PANES_MIN_WIDTH`/`IMPORT_PANES_MIN_WIDTH` (640) = list beside the chosen account, and
    `PANES_ROOMY_MIN_WIDTH` (1000) = full detail (below it, a tablet gets narrower list rows and a
    `compact` pane: no balance chart, fewer movements). **Cuentas**: the grid of `AccountCard` tiles is
    gone; `AccountListRow` (icon, name, balance, selected = soft fill + left mark) in the same groups
    (currency/type) and `AccountPane` (the account's active cards as `AccountVisualCard`, primary first,
    the 30-day balance, latest movements, "Importar" and "Abrir cuenta"). The chosen account lives in
    the URL as `?cuenta=<id>` (first one when absent). **Below 640px (phone) there is no pane: tapping a
    row navigates straight to `/accounts/:id`** (a side panel with a summary first was tried and
    dropped). **Importar**: `ImportPane` shows the chosen account (movement count, last movement date)
    or "Todas las cuentas" (the whole mifik spreadsheet, template only), and `ImportActions` offers
    the three ways in as buttons (bank statement first, download and upload the template);
    `AccountImportPanel` stays as the narrow-width surface. i18n `accounts.pane.*`, `import.pane.*`.
    Cuotas: from `sm` the plan row's progress bar grows into the free room (`InstallmentPlanList`)
    instead of a fixed 64px.
    Amendment (template v2: accounts, cards, statements and "Reemplazar todo", 2026-10-07):
    `TEMPLATE_VERSION` = 2 (a v1 file is refused as outdated). Three new sheets, defined in
    `templateSpec.ts`: **Cuentas** (name, type, currency, institution [linked to the catalogue by
    name when it matches], number, `openingBalance` = the balance BEFORE the first movement,
    credit limit/initial used, overdraft, ceiling, minimum %, status), **Tarjetas** (account,
    kind, last4, expiry mm/aaaa, network, virtual, additional, holder, own limit, one extra-currency
    limit, active; the first CREDIT card of an account is its primary) and **Facturaciones**
    (account, currency, start, close, due, paid on, amount paid, paid from). The browser mints a
    UUID v7 TEMP id per defined account/card (`lib/tempRowId.ts`); `planTemplateImport`'s
    `planDefinitions` validates them with `BankAccount.planCreation` + the account-number,
    overdraft and credit-settings rules and adds them to the lookup, so every other sheet is checked
    against them like existing ones (defined accounts are always `ADD`). The handler creates them
    (`BankAccountRepositoryPort.createWithCardsWithTx`, card/limit `createWithTx` variants) and maps
    temp → real ids everywhere. New request field **`mode`**: `MERGE` (default) or **`REPLACE`**,
    which first empties the user's data in the same `$transaction`
    (`application/template-replacement.ts`'s `purgeUserDataWithTx`: movements, plans, debts,
    recurring, savings entries/goals, then accounts — cards, limits, billing settings, periods and
    wallet go by cascade; attachment FILES in S3 are not removed), creates an "Efectivo" if the file
    has no CASH account, and (REPLACE only, `IMPORT_STATEMENTS_REPLACE_ONLY` otherwise) rebuilds
    each billing period with the steps of "Generar facturación" and, when paid, of "Pagar"
    (`paidFrom` set: a STATEMENT_PAYMENT expense on that account + pool down, via `payTowards`) or
    bookkeeping only (`CreditStatement.settleImported`, the money already being a transfer).
    Imported closes/dues are the END of the day in UTC (imported movements sit at UTC midnight).
    The preview's new `replaces` counts what would be deleted (each port's `countForUser`).
    **Dates are the user's zone, not UTC** (fixed 2026-10-08): `resolveTemplate`'s `iso(ymd)` is
    `new Date("<ymd>T00:00:00")` (START of the typed day, local) and `isoEnd` the local
    `23:59:59.999`, like every form of the app and the statement importer. The first version used
    midnight UTC, which in Chile is the previous evening: every imported movement and statement
    start showed a day early ("4 jul" for a period that starts 5 jul). The pre-filled export's
    `day()` reads both (an instant at exactly UTC midnight → its UTC day, any other → its local
    day), so data imported before the fix still exports on the right day; to repair it, re-apply
    the file with "Reemplazar todo".
    **Foreign-currency statements** (USD of a CLP card): their Facturaciones row carries
    `Moneda`; the bank's "traspaso deuda internacional" lines are NOT part of a period's amount
    (they move a period's debt into the next CLP statement), so they are not movements of the
    file — a USD period is simply marked paid (`Pagada el` + `Monto pagado`, no `Pagada desde`:
    `settleImported`, bookkeeping only; the CLP side is an ordinary row). Because the card's own
    USD limit would otherwise keep every charge ever made, the planner emits a **`settle`
    event** (`MoneyEvent.kind`) at `paidAt` for such a period — its declared amount or its own
    net in the window — that lowers the running usage of that card's limit in that currency,
    mirroring how a PAID period drops out of `sumsForCard` in the app.
    Pagos de cuotas gains **"Libera cupo"** (`freesCredit`, default yes): No = the card payment
    that covered a credit-plan instalment is in the file already, so marking it paid must not free
    the pool again. The pre-filled export (`templateData.ts`) fills the three sheets, writes a
    statement's payment on its row, prepayments as transfers, plan interest as an issuer charge,
    skips credit-plan instalments settled by a statement (rebuilt with it) and sets "Libera cupo"
    to No when the card's pool equals its opening debt plus its movements. `BankAccount` DTO gains
    optional `creditUsedInitial`. Reads take an optional trailing `tx` (`findOpenForAccount`,
    `sumLinkedTransactions`, `netForStatement`, `listBillableForCards`,
    `billedInstallmentsForStatement`, `listUnbilledDueForPlans`, `sumBilledForStatement`) so the
    rebuild sees its own uncommitted writes. Rows with "ID fik" are no longer dropped by the
    reader: flagged `existing`, skipped on MERGE, the history on REPLACE. Web:
    `TemplateImportPanel` gains an Agregar / Reemplazar todo selector (a file with only existing
    rows opens in Reemplazar), shows what gets deleted and enables the destructive submit only
    after typing REEMPLAZAR; defined accounts show "nueva" and no balance-mode toggle. i18n
    `import.template.{sheets,columns,columnHelp,values}.*` for the new sheets and
    `import.template.ui.*`. Verified on real local data: export → REPLACE preview reproduces every
    account's balance and credit used exactly.
  - **Custom categories** (specs/044, 2026-12-13, supersedes "global, read-only" below): each person can
    create their own categories — name (1–30, trimmed), icon (`reference.CATEGORY_ICONS`, ~60 keys) and
    type (EXPENSE/INCOME/BOTH), up to `CUSTOM_CATEGORY_LIMIT` = 10 (was 30; anyone with more keeps them, only creating is refused; every category now carries `usageCount`, shown in the table's "Registros" column). They live in the SAME `category` table
    (migration `20261213140000_custom_categories`, expand only): new `userId` (NULL = catalogue; FK
    `user` Cascade, so deleting the account deletes them), `name`, `icon`, `nameKey`
    (`reference.normalizeCategoryName`: lower-case, no accents, spaces collapsed), `code` now nullable
    (only the catalogue has it); a CHECK makes a row either catalogue or own, and a partial unique index
    `(userId, nameKey)` gives the per-person unique name. A name may not repeat a catalogue name in
    Spanish or English either (`CATALOGUE_CATEGORY_NAMES` in contracts, generated from the i18n catalogs
    and checked against them by `categories.test.ts` — the API holds no localized text). Isolation: the
    adapter applies `userId IS NULL OR userId = :me` to every read; `CategoryLookupPort.findById(userId, id)`
    and `assertSelectableCategory(lookup, userId, id, type)` take the user, so a foreign category is
    `CATEGORY_NOT_FOUND`. Endpoints (all authed): `GET /categories` (catalogue + own, each own with
    `usageCount`), `POST` (form (b); cap counted under a per-person advisory lock →
    `CATEGORY_LIMIT_REACHED`; `CATEGORY_NAME_TAKEN`), `PATCH /:id` (name/icon/type; a type that would
    orphan rows → `CATEGORY_KIND_IN_USE`), `GET /:id/deletion-impact` (counts per movements / instalment
    plans / fixed expenses / movement templates + `hasExpense`/`hasIncome`), `DELETE /:id` with
    `{ replaceWith: id | null }` (one transaction: lock the row, reassign through each table's
    `category-usage.port` — `transaction`, `installment-plan`, `recurring-expense`, `movement-template` —,
    then delete; the replacement must be visible, not system and fit every type it takes over, else
    `CATEGORY_NOT_ALLOWED`). Catalogue/system rows are never editable (`/categories/:id` answers 404).
    Web: `/categories` ("Categorías", group Configuración; own list with use counts + the catalogue as a
    collapsed read-only list; its guide is a follow-up, `/categories` is in `HELP_EXCLUDED_NAV`),
    `CategoryFormPanel` (name, type, icon grid), `DeleteCategoryConfirm` (counts + "Pasar a…"), and
    `CategorySelectField` — the picker of movements, plans and fixed expenses with "+ Nueva categoría"
    (creates on top of the form and selects it). `useCategoryCatalog` resolves `nameOf` (own name or
    `categories.<code>`), `iconOf` and `optionsFor`; `categoryIcon(code, iconKey)` picks the icon.
    Excel template: the export writes an own category by name; on import an unknown name is created as a
    `BOTH` own category when the person confirms (`resolveTemplate`'s `createUnknownCategories` →
    `pendingCategories`, created by `TemplateImportPanel` just before committing; not atomic with the
    import, harmless if it fails). "Descargar mis datos" includes own categories with name and icon.
    i18n `customCategories.*`, `nav.categories`, `errors.CATEGORY_NAME_TAKEN`/`CATEGORY_LIMIT_REACHED`/
    `CATEGORY_KIND_IN_USE`. Note: "Freelance"/"Honorarios" etc. already exist in the catalogue, so they
    can't be created again.
    **Hide / retype catalogue rows (2026-12-14)**: new table-domain `category-preference`
    (`userId`, `categoryId`, `hidden`, `kind?`; migration `20261214120000_category_preferences`,
    expand only): per person, a catalogue category can be hidden from the pickers
    (`useCategoryCatalog.optionsFor` skips `hidden` unless it is the current value) and serve another
    type (`kind` = the effective one, `kindOverridden`; the API validates with it —
    `PrismaCategoryRepository` composes the preference port). `PATCH /categories/:id/preference`
    `{hidden?, kind?: null = catalogue's}`; system rows → 404; a type that would orphan rows →
    `CATEGORY_KIND_IN_USE`. `/categories` is ONE alphabetical list grouped by letter (own + catalogue + automatic), tabs
    Todas/Gastos/Ingresos/Ocultas (underlined text, no pills), search, per-row type select + eye on
    catalogue rows (pencil/trash on own), and a bulk bar (Ocultar/Mostrar, Cambiar tipo) over selected
    catalogue rows; no animation on hide (frequent action). **System categories are pickable too** (2026-12-14):
    `isCategorySelectable` no longer refuses `isSystem` (movement forms, plans, series, templates, import,
    category filter — whose vocabulary now includes every category the set holds); they can also be
    hidden/retyped; their names stay reserved for own categories.
  - **category** (global movement-category catalogue, 2026-09-25): `Category` (table `category`) =
    ONE seeded, read-only catalogue shared by every user — `code` (`@unique` business key the seed
    upserts by, never the PK), `kind` (`CategoryKind`: EXPENSE/INCOME/BOTH), `isSystem`, `sortOrder`.
    **No display name is stored**: the API never returns localized text, so the web resolves `code`
    to `categories.<CODE>` in es/en (and to an icon via `shared/lib/categoryIcons.ts`'s code map).
    `Transaction`/`InstallmentPlan`/`RecurringExpense` replaced their free-text `category` column
    with a **`categoryId`** FK (`onDelete: SetNull`); every contract/filter followed
    (`transactionFiltersSchema.categoryId` is an exact match, `GET /transactions/summary` returns
    `categoryIds`, update schemas take `categoryId: null` to clear). `GET /categories` (its own
    Facade, same shape as `/currencies`). Writers validate a body `categoryId` through
    `category/domain/category-policy.ts`'s `assertSelectableCategory` over the leaf
    `CategoryDataModule`'s `CategoryLookupPort` — must exist (`CATEGORY_NOT_FOUND`) and satisfy
    `reference.isCategorySelectable(category, type)` (`CATEGORY_NOT_ALLOWED`: a system row, or one
    of the other movement type; a transfer passes no type, so only system rows are refused; plans
    and recurring series are always `EXPENSE`). An UPDATE only validates a CHANGED category, so
    re-sending a server-assigned one passes. **System categories** (`reference.SYSTEM_CATEGORY`:
    SAVINGS, DEBTS, INTEREST, STATEMENT_PAYMENT, CARD_PREPAYMENT) are catalogue rows the server
    assigns itself — the eight handlers that used to hardcode "Ahorro"/"Deudas"/"Intereses"/"Pago
    facturación"/"Prepago tarjeta" now call `CategoryLookupPort.idForSystemCode(...)`; they're
    returned by `GET /categories` (so the web can label them) but never offered in a picker. Web:
    `domains/reference`'s `useCategories` + **`useCategoryCatalog()`** (`nameOf`/`codeOf`/
    `optionsFor(type, currentId)` — the picker options, filtered by the same contract predicate,
    plus the current value so an edit never drops a server-assigned category) and a by-id
    `CategoryIcon` (the shared `shared/ui/category-icon.tsx` is now `CategoryCodeIcon`, by code);
    every movement/plan/series picker lists the catalogue instead of the user's own history — the
    old history-derived list made a brand-new user's picker empty with no way to create a first
    category. Switching a movement's type drops a category that no longer fits it. Seed: the 28
    rows (`CATEGORY_CATALOGUE`, upserted by `seedCategories()`, anything not in it deleted) plus
    `SEED_CATEGORY_LABELS` mapping the demo data's Spanish labels to codes (transfer legs stay
    uncategorised). **Deferred on purpose**: user-created categories (rename/hide/merge) — planned
    as `category` rows with a nullable `userId`/`name`, see `docs/PENDING.md` (Movimientos §2).
    Test helpers: `fakeCategoryLookup()` (unit) and `buildCategoryLookup`/`categoryIdFor(prisma,
code)` (integration/e2e — needs a SEEDED DB). No migration beyond `db push` + `db:seed`.
  - **custom-field / transaction-field-value** (specs/036, 2026-10-24, "Campos personalizados en
    los movimientos"): each person defines their own fields for movements — "Transferido",
    "Reembolsable", "Viaje"… **`custom-field`** (table `custom-field`, four layers): `name` (1–40,
    unique per person by `nameKey` = lower-case, no accents, spaces collapsed), `type`
    (`CustomFieldType`: BOOLEAN/TEXT/NUMBER/DATE/OPTION), `options` (JSON `[{id: uuidv7, label}]`, ids
    minted by the client so a default can name one; ≤ 50; a value stores the option id, so renaming
    never touches values; removing one a movement uses → `CUSTOM_FIELD_OPTION_IN_USE`), scope
    (`scopeMovementKinds` EXPENSE/INCOME/TRANSFER — a transfer leg is TRANSFER, never EXPENSE/INCOME —,
    `scopeRestrictAccounts` + `scopeAccountIds` [not a FK; deleting an account removes it from every
    scope in the same transaction, and a scope left with none applies to NOTHING, `scopeBroken`],
    `scopeCardKinds` [a movement without a card doesn't match]; empty = no restriction),
    `defaultValue`, `showAsColumn`, `sortOrder`; ≤ 3 per person (`CUSTOM_FIELD_LIMIT_REACHED`; templates ≤ 5, `MOVEMENT_TEMPLATE_LIMIT_REACHED`; since 2026-12-12 — a person who already had more keeps them, only creating is refused); the
    type locks once a movement holds a value (`CUSTOM_FIELD_TYPE_LOCKED`). The rules are the
    contract's pure functions (`customFields.parseFieldValue`/`fieldAppliesTo`/`fieldShowsFor`/
    `normalizeFieldName`, `packages/contracts/src/custom-fields/rules.ts`), used by the `CustomField`
    aggregate and the web alike. **`transaction-field-value`** (domain + infrastructure only): one row
    per (movement, field), `@@unique([transactionId, customFieldId])`, typed columns
    (`booleanValue`/`textValue`/`numberValue Decimal(24,8)`/`dateValue`/`optionId`), **"sin valor" =
    no row**, `onDelete: Cascade` from movement and field; every write by hand clears the cover columns
    (`coveredByTransferGroupId` + `coverPreviousValue` `{type, value}`). **Endpoints**: `GET/POST
/custom-fields`, `PATCH/DELETE /custom-fields/:id`, `POST /custom-fields/scope-count` (FR-005,
    read), `POST /custom-fields/:id/assignments/preview` (read), `POST …/assignments` (bulk,
    `Idempotency-Key`, op `customField.assign`, ≤ 5.000, answers `previous` for undo) and `POST
…/assignments/revert` (compare-and-set: only where the value is still the one set); `PATCH
/transactions/:id/custom-fields` (its own controller in `custom-field`, so a read-only movement can
    still be labelled — FR-012); `GET /transactions/summary/by-field/:fieldId` (counts and totals per
    value + "empty" within scope); `POST /transactions/transfers/cover` ("Transferir pendientes",
    `Idempotency-Key`, op `transaction.coverTransfer`: one transfer for the sum of movements of one type
    and one currency — that of both accounts —, `COVER_SELECTION_INVALID`/`COVER_SELECTION_CHANGED`,
    value rows locked `FOR UPDATE`, a concurrent insert collides on the unique key). **Filter**:
    `GET /transactions` and `/summary` take `cf` + one of `cfv`/`cfEmpty`/`cfHasValue`/`cfText`/
    `cfMin`+`cfMax`; `transaction-list-filter.ts`'s `resolveListFilter` turns it into
    `TransactionListFilter.ids`/`excludeIds`/`scope` through the other domains' ports — `transaction`
    never reads the values table (Principle VI; limit ~30.000 ids, `docs/PENDING.md` Movimientos §11).
    The shared `infrastructure/transaction-where.ts` builds the `where` for the list, the summary and
    `TransactionScopeLookupPort` (new, leaf of `transaction`: `countInScope`/`idsInScope`/
    `idsForFilter`/`factsFor`). `CardAccountRepositoryPort.kindsForUser` turns card kinds into card ids.
    **Defaults** (`transaction/application/custom-field-values.ts`'s `resolveCreationValues`) are written
    only on movements the person creates: `POST /transactions` (`customFields`), `POST
/transactions/transfers` (`outgoingCustomFields`/`incomingCustomFields`), `POST /import/transactions`
    and `POST /import/template` (`customFields` per row); a value for a field that doesn't apply →
    `CUSTOM_FIELD_NOT_APPLICABLE`. Movement responses carry `customFields` (optional in the contract).
    **Undo of "Transferir pendientes" (FR-025)**: deleting that transfer (`RemoveTransferHandler`, a leg
    via `RemoveTransactionHandler`, account deletion) runs `revertCoverWithTx` in the same transaction —
    each covered movement gets its previous value back (or loses its row) unless edited by hand since;
    `GET /transactions/transfers/:groupId` returns `coveredCount`; `removeTransferPairWithTx` is new.
    Template REPLACE clears account scopes (`clearAccountScopesWithTx`). Migration
    `20261024050901_custom_fields` (expand only). **Web**: sidebar "Columnas propias" (en "Custom columns"; `/custom-fields`, group
    Configuración — renamed from "Campos" and moved out of Tu dinero 2026-10-24; UI says "columna", code keeps "custom field" —, `SlidersHorizontal`; the account detail's Movimientos tab shows the same columns, minus those restricted to other accounts), `domains/custom-fields/` (route = list beside the open column's `CustomFieldDetail` [`?columna=<id>`; by its own width, `CUSTOM_FIELDS_PANES_MIN_WIDTH` 820, else list then one screen per column; scope as a sentence, values × currency table, "Transferir pendientes" → `/transactions?cf=…&cfv=false&transferir=1`, which arrives selecting every filtered movement] and its summary
    per value linking to `/transactions?cf=…`, `CustomFieldFormPanel`, `CustomFieldInputs`,
    `TransactionCustomFieldsSection` in the movement detail, `lib/fieldValues.ts`); Movimientos gains
    `CustomFieldFilter` (state in the URL, `lib/customFieldFilter.ts`; arriving with one drops the month),
    `showAsColumn` columns in `TransactionTable`, a selection mode ("Seleccionar", checkboxes, "todos los
    del filtro") with `BulkAssignBar` (confirmation above 20, sonner "Deshacer" 10 s) and
    `CoverTransferPanel` (2026-11-19: the bar keeps only type, dates, "Filtros (n)" and
    "Seleccionar"; account, card, category, the custom-field filter and "inactivas" live in a
    `SidePanel` opened by "Filtros", shown as removable chips with "Limpiar filtros"
    [`TransactionFiltersBar`, `PillSelect.tsx`]; `BulkAssignBar` floats sticky at the bottom, above
    the phone tab bar, shows what the selection adds up to per currency (only Gastos, only Ingresos,
    or Total · Ingresos · Gastos when both), and the wide table has a header checkbox for the loaded
    rows; **"Transferir pendientes" is gone from the web** — too specific to one column:
    `CoverTransferPanel`, the selection bar's button, the column detail's link and the `transferir=1`
    arrival were removed, i18n `customFields.cover.*` too; the API's
    `POST /transactions/transfers/cover` and the undo when that transfer is deleted stay, so covers
    made before still revert; the KPI strip
    shows one currency at a time with tabs in its header); the movement form shows the defaults before saving, a duplicate copies the
    values, and an edit saves changed values through their own endpoint. The template gets one column
    per field after "ID fik" (`import/lib/templateCustomFields.ts`, keys `cf:<id>`; Movimientos, and
    Traspasos for a field whose scope includes transfers; read by header = field name; pre-filled
    export writes the values). i18n `customFields.*`, `nav.customFields`, `errors.CUSTOM_FIELD_*`/
    `COVER_*`, `import.template.customFieldHelp`.
  - **Savings contributions are RESERVATIONS, not movements** (2026-12-13, supersedes every "an aporte is a real EXPENSE / `WITHDRAW_TO_ACCOUNT` creates an INCOME" rule of specs/018 above): the money never leaves its account, so creating/editing/deleting a `SavingsEntry` creates no `Transaction` and moves no `currentBalance` (`SavingsEntry.bankAccountId` = the account holding it; `transactionId` is legacy, always null now). Closing a goal with `WITHDRAW_TO_ACCOUNT` (UI: "Liberar el dinero"; `accountId` in the body is optional and ignored) only ends the reservation — no INCOME; `FREE_SAVINGS`/`TRANSFER_TO_GOAL` still reassign entries. An account's reserved money = Σ aportes of OPEN goals + ahorro libre (a closed goal releases it): `SavingsEntryRepositoryPort.reservedByAccount`, overlaid on `GET /accounts` and `GET /accounts/:id` as the optional `BankAccount.savingsReservations: {savingsGoalId|null, amount}[]`; the web account detail shows "Reservado en metas" (per goal) and "Disponible" = balance − reserved. **Warn only**: nothing refuses a spend that exceeds the available amount (Disponible may go negative, shown in red). Migration `20261213120000_savings_as_reservations` undoes the old model on existing data (gives each account back the "Ahorro" expenses, takes back the close INCOMEs, deletes those movements, nulls `transactionId`/`closeTransactionId`/`closeAmount`). `transactions.sourceOf`'s `SAVINGS`/`SAVINGS_WITHDRAWAL` stay only for legacy rows.
  - **wallet-item-dashboard**: `WalletItemDashboard` (table `wallet-item-dashboard`) `(accountId? | cardId?, order)` — a user-curated set of pinned cards **or** accounts for the dashboard "wallet" (exactly one of card/account; XOR enforced in its aggregate; `onDelete: Cascade`). Endpoints `GET/POST /wallet`, `PATCH /wallet/reorder` (`{ids[]}`), `DELETE /wallet/:id`. Amendment ("Arma tu cartera", 2026-09-27): the wallet holds **at most `wallet.WALLET_MAX_ITEMS` = 4** (`POST` answers `WALLET_FULL` 409 past it) and gains **`PUT /wallet`** (`wallet.replaceWalletSchema`: the whole wallet, in display order, each account/card once, ownership-verified per entry) — `ReplaceWalletHandler` → `WalletItemRepositoryPort.replace` (delete + recreate in one `$transaction`; retry-safe, the result depends on the body alone). Web: `WalletAddModal` is now the "Arma tu cartera" editor (canvas design F2): left, every active account with its cards nested under it, each row labelled Cuenta/Tarjeta and showing "N · En el Panel" once picked (the rest lock at 4); right, the wallet as the Panel draws it (the same `AccountVisualCard`) with reorder/remove, and a notice when a debit/prepaid card repeats its own account's balance. The draft logic is pure (`dashboard/lib/walletDraft.ts`) and saved with one `PUT`; `WalletCards` remounts the editor on each open (`key`) so a cancelled edit leaves nothing, and the Panel shows at most 4 tiles (a wallet saved before the limit is cut to its first 4): once full the "Añadir" tile disappears and an "Editar cartera" button sits in the header next to "Organizar". i18n `wallet.editor.*`, `errors.WALLET_FULL`.
  - **exchange-rate** (specs/030, 2026-10-08): `ExchangeRate` (table `exchange-rate`) = the daily value of the
    **dólar observado (`USD`) and the UF (`CLF`) in pesos** — global reference data (no `userId`; authed and
    read-only: `GET /exchange-rates?currency&from&to`, ≤ 400 days, answers `{ items, latest: {USD, CLF} }`),
    one row per currency and **Chile calendar day**, `@@unique([currency, date])`. `valueDate` is the day the
    source published the value, so a "dato arrastrado" is `valueDate < date` (**derived, never a stored flag**;
    contract helpers `isCarried`/`rateOn`) and the real value replacing it just raises `valueDate`.
    **Recording**: `ExchangeRateCron` (thin trigger, `infra/cron`) → `RecordExchangeRatesCommand`
    (`scope: "system"`) every hour **08:00–20:00 America/Santiago** and once at boot (skipped when
    `NODE_ENV=test`): it reads the source through `ExchangeRateSourcePort`, seeds 365 days
    on an empty table (current AND previous year's series, discarding entries dated after the day being
    filled — the UF is published ahead), fills any gap from the series, and a failed call **writes nothing**;
    only the 20:00 tick copies the last known value forward. The dollar of the day is rarely published at
    08:00, so the later ticks are how the real value replaces a carried one. Writes are one atomic
    `INSERT … ON CONFLICT DO UPDATE … WHERE valueDate >=` (Principle VII form (b)). **The rule it amends**:
    the app may SUGGEST a conversion, but no domain rule compares amounts of two currencies and nothing
    Amendment (two sources, retries and repair, 2026-10-23 — after 2026-10-22, when the four ticks
    then in place [08/12/16/20] all timed out against mindicador.cl and the day was carried): **the
    Banco Central de Chile is the primary source** — `BcchSource` (its statistics API, BDE REST
    `GetSeries`, series `F073.TCO.PRE.Z.D` dólar observado and `F073.UFF.PRE.Z.D` UF; dates come as
    `DD-MM-YYYY`, days without publication as `statusCode: "ND"` and are skipped) — with
    `MindicadorSource` behind it (`FallbackExchangeRateSource`: the next source only on
    `ExchangeRateSourceUnavailableError`, any other error surfaces). Wired by a factory in
    `exchange-rate.module.ts` only when the optional **`BCCH_API_TOKEN`** is set (Parameter Store
    `/fik/prod/BCCH_API_TOKEN`; a free BDE account's API Key Token, **valid ONE year** — renew it there
    and in Parameter Store); without it, mindicador alone as before. Both adapters go through
    `infrastructure/fetch-json.ts` (2 attempts × 15 s, 1 s apart; retries timeouts, network errors and
    5xx, never 4xx or bad JSON; the URL, which carries the token, is never logged). The cron ticks
    **every hour 08:00–20:00** again (`0 8-20 * * *`): a tick returns without calling anyone once
    today's real values are stored. **Carried days are repaired**: a stored day is never a "gap"
    again, so the handler's `repairCarried` re-checks the carried rows of the last 7 days against
    the source's history on every run that reaches it and takes any value published on the day
    itself; weekends and holidays have nothing newer and stay carried (USD weekend days are not even
    asked about; the UF is published every day). Public pages cite "Banco Central de Chile, Base de
    Datos Estadísticos" (link `https://si3.bcentral.cl/Siete/`) and say the data are the Bank's
    property, as the BDE terms require.
    converted is persisted unless the person confirmed what they saw (Constitution 2.4.0). Web: the
    "Tipos de cambio" screen (`/exchange-rates`, sidebar "Tu dinero": today's values, 30-day/1-year chart,
    table by date, one-day jump); `useRateOn`/`useLatestRates`; **`useAmountSuggestion`/`useSuggestedAmount`**
    (USD → CLP only: the origin amount is the base, the other side is an editable estimate that stops
    following once typed and never changes the base); **`ApproxAmount`** ("≈ $950.000 · estimado, valor del
    8 oct" under USD accounts' balances, masked with "ocultar saldos", renders nothing without a rate and
    nothing for CLF — a UF account has no per-account hint); **`estimatedTotalClp`/`EstimatedTotalLine`** (the
    net worth's ONE "≈ todo en CLP" beside its per-currency figures, UF included, null when any foreign balance
    has no rate). `convertAmount(amount, rate, toCurrency)` in `@finance/money` is the single conversion
    (rounds to `currencyScale`). The static `shared/lib/fx.ts` table is **gone**. The amount inputs now take the
    cents a currency has (`parseTypedAmount`/`formatTypedAmount`/`amountToInput`/`limitDecimals`: USD 2, CLP 0),
    and editing a movement no longer truncates them.
    Amendment (public read, specs/033, 2026-10-21): **`GET /public/exchange-rates`**
    (`presentation/public-exchange-rates.controller.ts`) — the SAME query, handler and response as
    the authed route, with NO guard, `Cache-Control: public, max-age=300`, no cookie read: the named
    exception of Principle II (constitution 2.7.0) for public reads of global reference data. The
    public site's indicator pages are built from it and refresh with it. Both routes now also answer
    **`first: { USD, CLF }`** (oldest recorded day per currency, new port method `firstDate`), optional
    in `listExchangeRatesResponseSchema` so an older API still parses. `isCarried`/`rateOn` and the
    range constants moved to the zod-free `packages/contracts/src/exchange-rates/rules.ts`
    (`@finance/contracts/exchange-rate-rules`, re-exported from `exchangeRates`), and
    `formatRate`/`formatRateChange`/`formatPercentChange` moved from `apps/web` to `@finance/money/rate-format`
    (no `decimal.js`; the web's `lib/formatRate.ts`/`formatChange.ts` re-export them).
  - **Paying/prepaying a statement in another currency (specs/030, absorbing 028 US2, 2026-10-08)**: until now
    `POST …/pay` ignored `chargedAmount` and the billing table showed no action on a foreign period. Now a period
    whose currency differs from its account's takes **two amounts** — `amount` (the period's) and `chargedAmount`
    (what left the source account, its own currency; required when they differ, `STATEMENT_PAYMENT_CURRENCY_AMBIGUOUS`)
    — and writes the source EXPENSE plus an **INCOME settlement** (`Transaction.settlesStatementId`, no period) on the
    account's **PRIMARY card, which must hold a `CardLimit` in that currency** (`CARD_LIMIT_NOT_FOUND` otherwise,
    never a choice between additional cards). `creditUsed` never moves. `PayCreditStatementHandler` now re-reads the
    statement under `findByIdForUpdateWithTx` inside the transaction (two payments with different idempotency keys
    can no longer both validate against the same remaining). `POST …/prepay` accepts `chargedAmount` for the OPEN
    period of another currency (the source EXPENSE carries `settlesStatementId` + `prepaymentAccountId`, not
    `prepaymentStatementId`, so editing it never reconciles `creditUsed`); `PATCH …/payment` corrects both
    movements. Both movements are read-only in Movimientos (`TRANSACTION_LINKED_TO_STATEMENT`) and a card's usage
    (`sumsByCard`/`sumsForCard`, `STILL_OWED`) leaves out a settlement whose statement is already PAID, as it does
    its purchases. Web: `PayStatementPanel` (`intent: "pay" | "prepay"`, the pesos suggested from the payment
    date's rate), `BillingSection` shows Pagar/Prepagar/Modificar pago on foreign periods, `EditStatementPaymentPanel`
    takes the corrected pesos too; transfers USD → CLP show the destination amount. **Completed (2026-10-15):** (1) paying, prepaying and correcting a statement's payment check the SOURCE account like any expense (`source-funds.ts`'s `assertSourceCovers`: prepaid never negative, overdraft floor; in another currency, the pesos that leave); (2) a short USD payment's `carriedOverAmount` counts in the primary card's USD usage, displayed (`account-dto.mapper.ts`'s `foreignLimitWithCarry`) and validated (`transaction/application/card-limit-usage.ts`'s `cardLimitUsage`), via `CreditStatementLookupPort.carriedOverOwed`; `STILL_OWED` treats a TRANSFERRED period as settled; (3) a USD prepayment's two legs share **`Transaction.settlementPairId`** (migration `20261015120000_settlement_pair`, backfilled) and deleting either from Movimientos undoes the pair while its period is unsettled; (4) spec 028 US3: **`POST`/`DELETE /accounts/:id/credit-statements/:statementId/transfer`** (`TransferStatementHandler`/`UndoTransferStatementHandler`, idempotent, ops `creditStatement.transfer`/`.undoTransfer`; aggregate `transferTowards`/`transferReversal`/`undoTransfer`; the pesos charge is a `financeCharge` with category `CURRENCY_TRANSFER` on the open CLP period, read-only via `CreditStatementLookupPort.transferInfoFor`, overlaid as `transferStatementId`); web `TransferStatementPanel` + "Deshacer traspaso" in `BillingSection` (i18n `accounts.transfer.*`). **Deshacer pago (2026-10-15, both currencies):** `DELETE /accounts/:id/credit-statements/:statementId/payment` (`UndoStatementPaymentHandler`, idempotent, op `creditStatement.undoPayment`) and deleting a payment's movement from Movimientos (its source EXPENSE, `paidStatementId`; or the USD settlement INCOME) run the SAME `credit-statement/application/statement-payment-undo.ts`'s `undoStatementPaymentWithTx`: aggregate `paymentReversal`/`undoPayment` (back to PENDING, the close stays), both movements deleted, the source gets back what the EXPENSE took (the pesos of a USD period), in the account's currency the paid amount goes back onto `creditUsed` and the instalments it settled are BILLED-unpaid again (`InstallmentPlanRepositoryPort.unsettleForStatementWithTx`), and a carried shortfall leaves its successor — refused once that successor is settled (`PAYMENT_CARRY_OVER_SETTLED`) or when the period was imported as paid (`STATEMENT_PAYMENT_NOT_UNDOABLE`). The DTO exposes `paymentReversal` (what the confirmation says). Editing a payment's EXPENSE is now refused (`TRANSACTION_LINKED_TO_STATEMENT`): before, it could be edited or deleted alone, leaving the statement paid with its money back. Web: "Deshacer pago" in `BillingSection` (only action of a PAID row, beside "Modificar pago" on a PARTIALLY_PAID one) and `transactions/lib/movementActions.ts`, the ONE rule for which row actions the table and the detail panel offer (i18n `accounts.undoPayment.*`).
  - **Automatic payment and correcting closed statements (specs/045, 2027-01-01)**: a credit card
    account can pay itself: `billing-settings.autoPaySince` (non-null = on) + `autoPayFromAccountId`
    (`SetNull`; null while on = "choose another"), written only by `PUT /accounts/:id/autopay`.
    `StatementPaymentCron` → `PayDueStatementsCommand` (`scope: "system"`) finds closed, unsettled
    statements in the ACCOUNT's currency whose due day (Chile calendar day, `domain/auto-pay.ts`)
    arrived and dispatches the user-scoped `PayCreditStatementCommand` for all that is left to pay,
    dated 12:00 UTC of the due day, with a fresh idempotency key and everything rechecked under the
    statement's lock. What was due before turning it on is NOT_COVERED. A failure keeps its code in
    `credit-statement.autoPayError` and is retried every run. `autoPayMode` (INCLUDED/EXCLUDED) is one
    statement's own choice (`PUT …/credit-statements/:statementId/autopay`); undoing any payment
    leaves it EXCLUDED. `autoPaid` + `Transaction.automaticPayment` (derived) label it.
    **A movement in a closed statement**: creating, editing, deleting or importing (bank file) one
    answers `409 STATEMENT_ANSWER_REQUIRED` with `details.questions`
    (`packages/contracts/src/common/statement-answer.ts`; JOIN = this one or the next, CHANGE = only
    confirm) and the client resends with `statementAnswers` (`expectedTotal` = what it was shown) and a
    NEW idempotency key. `credit-statement/application/statement-correction.ts` applies it in the
    movement's transaction: paid in full → total, both payment movements and the source's balance
    follow, pool untouched (in another currency the pesos that left don't change); paid short → the
    carry-over follows, refused once its successor is settled; never below what was paid
    (`STATEMENT_CORRECTION_TOO_LOW`). "Next" sets `Transaction.statementPinned`, which
    `netForPeriod`/`relinkToStatementWithTx` respect, so "Sincronizar" doesn't pull it back. Movements
    the recurring cron records never ask. Issuer charges (`financeCharge`) can be edited and give the
    pool back. Web: `AutoPayPanel`/`AutoPayStatus`, `useStatementQuestion` + `StatementQuestionDialog`
    (the ONE way to handle that 409), `StatementReconcile` ("Cuadrar con el banco": the typed figure is
    never saved), `useAttentionText`; `attentionItems` hides a statement that will pay itself and adds
    failures and accounts left `overdrawn`. Migration `20270102120000_statement_autopay`. Not covered:
    `docs/PENDING.md` (Cuentas §0c).
  - **Prepaying the NEXT statement (2027-01-01)**: `POST …/prepay` takes `target` (`CURRENT` default | `NEXT`): with an automatic payment (PAC) the bank charges the open statement in full, so the abono belongs to the one after it. `NEXT` moves the cash and `creditUsed` right away but not the open period's `prepaidAmount`: the movement keeps `prepaymentStatementId` = the open period with **`Transaction.prepaymentDeferred`** = true (migration `20270101210000_deferred_prepayments`), and every path that closes a period (`GenerateStatementsHandler`, cron included, and paying an OPEN one) runs `credit-statement/application/deferred-prepayments.ts`'s `releaseDeferredPrepaymentsWithTx`: re-point to the next period, add to its `prepaidAmount`, flag off. There is never a second OPEN period. Capped by the account's locked `creditUsed` (`PAYMENT_EXCEEDS_REMAINING`), account currency only (`PREPAYMENT_TARGET_NOT_ALLOWED`); `creditUsed` may go below zero (money in favour) once the full statement is paid. Editing/deleting it while deferred moves only `creditUsed`; `changePrepayment` caps only an abono that grows. Web: "Se descuenta de" (Esta facturación / La siguiente) in `TransactionFormPanel`'s Prepagar mode, and a row in the movement detail while it waits.
  - **Both sides of a prepayment (2027-01-01)**: a prepayment in the account's own currency also writes the settlement INCOME on the card (`settlesStatementId`, no card, no period), paired with its source EXPENSE by `settlementPairId` (= the expense's id, on both). The EXPENSE stays editable (`updatePrepaymentIncomeWithTx` copies amount and date to the INCOME); deleting either deletes both through `reconcilePrepaymentWithTx`. A deferred one moves both rows to the next period. Migration `20270101230000_domestic_prepayment_settlements` backfills earlier ones.
  - **Both sides of a statement payment (2026-11-10)**: paying a statement in the ACCOUNT's own currency now also writes the settlement INCOME on the credit account (`settlesStatementId`, no card, no period — the same row a foreign payment already wrote), so the payment shows in the credit account's Movimientos too; it counts in no period sum, pool tally or card usage (`EXCLUDE_SETTLEMENTS`/`STILL_OWED`), `creditUsed` still moves only through the handler, and undo/correct/sync move or delete it with the EXPENSE. The template REPLACE rebuild writes it as well. Migration `20261110120000_domestic_statement_settlements` backfills it for earlier payments. Same day: a TRANSFERRED statement's `amount` is now persisted (the adapter froze it only with `paidAt`, so it read "0" and "Deshacer traspaso" promised 0 back; backfill `20261110130000_transferred_statement_amount`), `TransferStatementPanel` asks the transfer date (`transferredAt`), and a debt's due date is optional in the form (`updateDebtSchema.dueAt` nullable clears it).
  - **idempotency-record** (specs/015, Constitution Principle VII form (c)): `IdempotencyRecord` (table `idempotency-record`) `(userId, key)` with `@@unique([userId, key])` — the mutual-exclusion lock itself, not a validation on top of one. Every money-moving write listed below reads a required `Idempotency-Key` request header (`packages/contracts/src/idempotency`, `requireIdempotencyKey` in `infra/http/idempotency-key.ts`; missing ⇒ `IDEMPOTENCY_KEY_REQUIRED` 400) and goes through `BaseIdempotentCommandHandler` (`infra/cqrs/base-idempotent-command.handler.ts`), a two-phase protocol: **(1) RESERVE** — `reserve(userId, key)` attempts the unique insert in its own transaction; a genuine collision comes back `EXISTS` and the record decides whether to **replay** the stored response (same operation, same request-hash — a canonical-JSON SHA-256 over the body, `infra/cqrs/request-hash.ts`), reject with `IDEMPOTENCY_KEY_REUSED` (409, different data under the same key — what protects "two identical coffees" from being conflated: identity is the KEY, never the content), answer `IDEMPOTENCY_IN_PROGRESS` (409, the original attempt is still running), or **take over** an abandoned reservation once it's stale (>60s, `IDEMPOTENCY_IN_FLIGHT_TIMEOUT_SECONDS`); **(2) EXECUTE** — the handler's `handleIdempotent()` opens ONE `prisma.$transaction` covering both the real effect (the movement, the debt payment, the statement payment, …) and `complete(tx, body, status)`, which stamps the record `COMPLETED` **inside that same transaction**. This ordering is the entire safety argument (`research.md` §3): `IN_FLIGHT` always implies the effect never committed, which is what makes taking over a stale reservation safe — completing AFTER the effect's own transaction (two separate commits) would leave a window where a crash applies the money but never marks it done, and a retry would duplicate it. Eleven operations are protected this way: `POST /transactions`, `POST /transactions/transfers`, `POST /installments`, `POST /installments/:id/payments/:seq/pay`, `POST /accounts/:id/credit-statements/:id/pay`, `POST /debts/:id/settle`, `POST /debts/:id/unsettle`, `POST /debts/:id/payments`, `DELETE /debts/:id/payments` (undo), `POST /savings/entries`, `POST /import/transactions` (since 2026-09-26, see the `import` bullet). A write that mutates state alongside the idempotency mark needs a `*WithTx(tx, …)` repository method (established precedent: `installment-plan`'s `create`/`createWithTx`) — this pushed transaction ownership from the adapter into the handler for `transaction`/`debt`/`savings-entry`, previously the adapter's own job. **`debt`'s four commands additionally do the entire read-mutate-write cycle inside that one transaction**, via `findOneForUpdateWithTx` (`SELECT … FOR UPDATE`) — wrapping only the write is NOT enough to close a concurrent-request race when the read happens in `loadContext()` beforehand (confirmed empirically: 6 concurrent `register-payment` requests advanced the counter by only 2 until the read moved inside the lock; fixed, 6 concurrent → exactly 6). A daily cron (`infra/cron/idempotency-cleanup.cron.ts`, mirroring `billing-generation.cron.ts`) purges attempts past their retention window via `PurgeExpiredRecordsCommand` (`scope: "system"`, the domain's own named exception to per-user scoping). The mechanism is invisible over HTTP by design — no controller of its own. **Known limitation, deliberately out of scope**: reloading the page mid-submit loses the in-memory key (`useIdempotencyKey`), so the resubmitted form is a genuinely new attempt and can duplicate — avoiding that requires persisting drafts, a separate feature. (`POST /import/transactions` was left out at first — it had no client and applied no delta — and was brought under the same protocol once it got both, 2026-09-26.)
- **`apps/web`** — **Vite + React 19 SPA**, consumes the API over HTTP only (`@finance/client`, configured with `VITE_API_URL` in `main.tsx`). Domain-first: `src/domains/<domain>/{api,hooks,components,routes}`. Routing **react-router v8** (single `react-router` package — `react-router-dom` no longer exists in v8; every import comes from `react-router`), data via TanStack Query, **reads the shared es/en catalogs of `@finance/i18n`** (`src/i18n` creates the instance). **Styling: Tailwind CSS** (design tokens as CSS variables in `src/styles/index.css`, dark-mode ready) with shadcn-style primitives in `src/shared/ui` (`button`, `input`, `label`, `field`, `select`, `searchable-select` [button + portaled, fixed-height (`max-h-60`) custom-scrollbar (`scrollbar-thin`) panel with an in-panel search box — for long option lists a native `<select>` can't restyle/height-cap, e.g. institutions (~20 banks) or currencies (168 ISO codes); `displayValue` prop lets the closed control show something narrower than the list label, e.g. a currency's bare ISO code while the open list reads "Name (CODE)"], `combobox` [free-text input + the same portaled dropdown pattern, for fields that accept a value not in the list — no longer used for categories, which are a fixed catalogue picked with `FormSelectField`], `card`, `badge`, `table`, `page-header`, `states` (kind-aware error/empty/loading — see the amendment
  below), `theme-toggle`, `switch`, `unsaved-indicator`, `overlay/` [the dialog family — Modal/Window/Drawer/ResponsiveSurface/FormSurface/ConfirmModal, see the overlay amendment below], `tabs`, `segmented`, `sparkline`) + `cn` helper (`shared/lib/cn.ts`); authed routes wrapped by `app/AppLayout.tsx`. The **Panel** (`app/DashboardPage.tsx` + `domains/dashboard`) is a frontend-only aggregation, "lo urgente primero" (2026-10-06): a "Requiere atención" strip (`attentionItems` in `lib/metrics.ts`: unsettled closed statements due within 7 days or overdue, read per credit card account by `useDueStatements` on the same query key as `useCreditStatements`, plus outgoing payments due within 3 days; each card links where it gets resolved), net worth with a Recharts chart (y scale, today marked, value on hover, nothing shown with hideBalances) and other currencies beside it unconverted, the month as two bars on one scale plus categories as single-hue ranked bars (the donut is gone: it used status colors as categories), upcoming payments (neutral date chips; a debt owed to you shows as an inflow, its amount is what is still pending) and the wallet. Layout by the Panel's own width: from 1100px two columns (and, with a viewport at least 720px tall, everything on one screen with no page scroll: net worth across two columns with the height split 1.3 : 1 between net worth (its chart takes what the text leaves, at least 96px) and the month/payments row (never under 14rem), so a short window shrinks the chart and a tall one grows both instead of stretching empty boxes; the Panel is never taller than its content (the tallest column, usually the wallet), so on a tall window it stops growing once every box shows whole, with no scroll inside, the month and the upcoming payments side by side under it, the wallet down the right; each box scrolls inside itself, the urgent cards sit on one line each, overdue in red with the short date), from 640px one column with side-scrolling cards, below that Mes/Pagos/Cartera tabs. Its header greets by first name and offers "Volver a este mes" when another month is shown, beside `shared/ui/month-picker.tsx`'s `MonthPicker` (one rounded group ‹ · month · ›; the middle opens a year of months in `DateField`'s calendar style, with "Este mes"); "Nuevo movimiento" moved to the shell. Libraries: **Recharts** (charts), **sonner** (toasts; `<Toaster/>` in `app/providers`), **@dnd-kit** (wallet drag-reorder). No DB access, never imports backend internals.
  Amendment (kind-aware error/empty states + "keep the chrome" convention, 2026-08-25):
  `shared/ui/states.tsx`'s `ErrorState` stopped being one generic sentence everywhere. Pass the
  query/mutation's own `error` (preferred over a hardcoded `title`) and it derives a **`kind`**:
  `connection` (the request never reached the server — not an `ApiRequestError` at all),
  `server` (it did; the title comes from `error.code` via the same `errors.<CODE>` map every
  mutation's toast already uses — "en lenguaje humano", not "algo salió mal"), `notFound` (404) and
  `unauthorized` (401/403) each get their own copy AND an escape-hatch link (`KIND_ESCAPE`:
  "Volver al panel" → `/`, "Iniciar sesión" → `/login`) since retrying rarely helps either one —
  a plain `<a href>`, not `useNavigate`, so the primitive still renders with no `<Router>` around it
  (unit tests included). `EmptyState` is `kind="empty"` of the SAME shell (not an error — the
  request succeeded, there's just nothing to show), so there's one component family, not two
  diverging ones. Visually: `error`/`connection`/`server`/etc. render as a centered **card** (solid
  border, a soft glow behind the icon, `max-w-[640px]`, `min-h-[420px]`) for a whole page's worth of
  failure; `empty` renders **plain** (bare icon, no border) — the same weight a table's own empty
  row already had. New **`inline`** prop renders any kind (error included) in that same plain,
  borderless look for embedding INSIDE existing chrome instead of replacing it — the house
  convention, now applied everywhere a page has a table or a KPI strip: the headers/labels/filters
  are static and don't depend on the response, so they render for real regardless of
  loading/empty/error, and only the row/body area shows the placeholder or the failure
  (`TransactionTable`'s `EmptyRow`, Cuotas' `PlanEmptyRow`, `InstallmentPlanTable`/`List`,
  `BillingSection`, all wired the same way: `<ErrorState inline error={...} onRetry={...} />` takes
  the empty row's spot when there's one). Skeletons follow the identical split — `MovementsTableSkeleton`
  (moved from `accounts` to `transactions`, its rightful owner, and reused by both the main
  Movimientos route and an account's own tab), `InstallmentsSkeleton` and `BillingTableSkeleton` all
  render their real headers/labels/filter controls up front and shimmer only the rows/figures, so a
  loading page never looks like a single dashed placeholder box. **A KPI/summary strip that would
  otherwise hide when there's no data now stays up with a dash/zero placeholder instead of vanishing**
  (`InstallmentKpiStrip`'s `EMPTY_CLP_KPIS`, `AccountsSummary`'s new `unavailable` prop) — the
  container's presence is what says "a summary belongs here"; disappearing entirely on a stale-data
  guard (below) would have looked like the feature broke, not like data being unavailable. **Stale
  cache guard**: react-query keeps the last SUCCESSFUL `data` across a failed refetch, so a
  connection drop right after a list loaded once would otherwise show real (old) numbers next to
  "se nos cortó la conexión" — `AccountsRoute`/`InstallmentsRoute`/`BillingSection` now derive their
  displayed list as `isError ? [] : (data ?? [])` before it reaches any summary, count or table.
  **Superseded by specs/031 (2026-10-09):** the landing below no longer lives in `apps/web` — see the
  `apps/landing` bullet. What follows is kept as the history of its content and design.
  Amendment (public landing, 2026-09-23 — port of `docs/prototypes/landing.html`): **`/` is no
  longer a protected route.** `app/HomeRoute.tsx` renders the public landing for a visitor and the
  Panel (`AppLayout` + `DashboardPage`) for a signed-in user — same URL, no redirect, so signing in
  from the landing flips it in place. New frontend-only domain **`domains/landing`** with public
  routes under Spanish slugs (Chilean market): `/producto/:view?` (one tab per app nav item —
  `cuentas`/`movimientos`/`cuotas`/`deudas`/`recurrentes`/`ahorros` — each its own URL; unknown
  slug → `/producto`), `/nosotros`, `/privacidad`, `/precios`, `/preguntas`. Every page wraps itself
  in `LandingLayout` (sticky header + footer + access panel); a PUSH/REPLACE navigation scrolls to
  top and focuses the page's `h1`, POP (first load, Back) doesn't (`useNavigationType`, not a
  first-render ref — each page mounts its own layout). Access is a side panel, not a page:
  `auth/components/AuthPanel` (a `SidePanel` with Iniciar sesión / Crear cuenta tabs) hosts the
  REAL `LoginForm` (extracted from `LoginRoute`: RUT+password, MFA step, passkey button, conditional
  autofill) and `RegisterForm`; CTAs open it via `useOpenAuth()`. **The panel is URL-driven**
  (`auth/lib/authRedirect.ts`): `?acceso=login|registro` opens it on that tab, `volver=<path>`
  (same-app paths only, `safeReturnTo`) is where a successful sign-in lands. `LoginRoute`/
  `RegisterRoute` are gone — `/login` and `/register` are `AuthRedirectRoute`s to
  `/?acceso=…` (bookmarks/password managers keep working), and `RequireAuth` redirects a
  signed-out visit to `authPath("login", <requested path>)`, so signing in returns to it. Both
  forms validate per field with the API's own rules (`auth/lib/validation.ts`: RUT check digit via
  `auth.isValidRut`, email, password ≥ 8, birth date; a malformed value shows on blur, "required"
  only after a submit attempt), share the typed RUT between login and sign-up, and show busy
  labels. `FormTextField` gained `onBlur`/`autoFocus` and a show/hide toggle on every
  `type="password"` row. **Visual model "E · Llave primero" (2026-09-23, chosen from 5 mockups):**
  no tabs and no visible chrome title (sr-only); login leads with a hero + "Continuar con llave de
  acceso" as the primary action, RUT + password below as the alternative (outline submit);
  sign-up uses `auth/components/UnderlineField` (label above, large value on an underline, check
  on a valid RUT, own password toggle), a live password checklist (`passwordRules`: ≥ 8 is the
  API's rule; letter+number and "not your RUT" are this form's own floor; a symbol is only
  recommended) and consents as `CheckCard` (a real checkbox) whose text links to `/privacidad`
  in a new tab. The sign-up submit is pinned in the panel footer (`formId` + `form=`). Login ⇄
  sign-up switch through a link at the foot of each view. Every figure on the landing is **sample data**,
  formatted with the real `formatMoney`/locale dates (`landing/hooks/useSampleFormat`); the product
  views are hand-built from shared primitives (`Card`, `Badge`, `Table`, `Tabs`, `CARD_KIND_STYLE`),
  NOT the real domain components (those need live DTOs). The home hero's visual (2026-09-24, canvas design H4) is
  `landing/components/HeroRidge.tsx`: a line chart whose line is the ridge of a faceted cordillera
  (lit/mid/shadow faces, snow, a far range, summit marker, end point ("today"); no baseline rule, tooltip, axis or guide rows) — from `lg` it is
  stretched to the viewport less 4rem per side, behind the copy (`preserveAspectRatio="none"`, 26rem tall, non-scaling
  strokes, both dots are HTML so they stay round); below that a block under the copy at its
  drawn proportions. Geometry is static data in
  `landing/lib/ridgeGeometry.ts`; every color is a `--ridge-*` token (both theme blocks). It
  replaced the isometric card stack (`HeroStack`), whose `landing.home.preview.*` card keys were
  dropped. Illustrative actions (Pagar, Sincronizar
  pagos, Cerrar sesión) render `disabled`. All copy lives under `landing.*` in es/en.
  Amendment (product tour removed, pages illustrated instead, 2026-09-25): the `/producto/:view?`
  guided tour of sample product screens is **gone** — `ProductRoute.tsx`, the six
  `components/product/*View.tsx` files, `MonthKpiStrip.tsx` and `landing/hooks/useSampleFormat.ts`
  are deleted, the router entry and the "Producto" nav item are removed, and `landing.product`/
  `landing.sampleAction` are dropped from both i18n catalogs — it duplicated the real app's screens
  with sample data and drifted from them every time the real ones changed. In its place, the home,
  Nosotros, Privacidad, Precios and Preguntas pages each got a hand-illustrated redesign (canvas
  option rounds C→E for home, N for Nosotros, P for Privacidad, PL for Precios, F for Preguntas),
  all under **`domains/landing/components/illustrations/`** (`paint.ts`'s `paint(name, alpha?)`
  helper — every fill/stroke goes through `style` since SVG presentation attributes can't resolve
  CSS variables — plus `StripedSun`, `FeatureVignettes`, `MatchingReceipts`, `PrivacyRings`), backed
  by a new `--illus-*` token set (both theme blocks in `styles/index.css`). Home: `WhySection` +
  `FeaturesSection` (`components/HomeSections.tsx`) replace the old claims/preview blocks —
  `WhySection` is the striped sun beside three numbered "por qué fik" points
  (`landing.home.why.*`), `FeaturesSection` is three alternating illustrated rows
  (`landing.home.features.*`: cards/calendar/currencies). Nosotros: two matching receipts, a ridge
  band under "cómo la construimos", three principles and an honest available/paused/
  pending status board (`landing.about.*`) — deliberately doesn't rule out a future bank sync,
  unlike an earlier draft. Privacidad: `PrivacyRings` (data at the centre of five rings) beside a
  five-layer index, then one detailed row per layer with a matching mini-ring
  (`landing.privacy.layers.{consent,access,sessions,visible,leave}.*`) and a "qué no hacemos" strip
  — the layer order and the ring lighting are the same sequence, fixed after an earlier draft put
  the sessions explanation on the wrong layer. Precios: **shows only the free plan** — a paid tier
  is an unresolved assumption, recorded in `docs/PENDING.md` under "Monetización", never promised
  publicly; one plan card beside three reasons it's free (`landing.pricing.reasons.*`).
  Preguntas: from `lg` a FIXED column (title, topic index, sign-up card) that never moves while the questions scroll (sticky jumped at the end of the page; the footer slides over it) beside grouped `<details>` questions
  (`landing.faq.groups`/`items.*`), **every question starts collapsed** (no `open` by default).
  Amendment (landing on tablet and phone, 2026-10-06, canvas "Cuadra · Landing responsiva"):
  the landing header used to `flex-wrap` its four sections and broke into 2-3 rows on a phone.
  `LandingLayout` now has three forms with ONE `<nav>`: below `sm` the nav is hidden and a menu
  button opens `LandingMenu` (a full-screen `Window`: sections with rules only between them; at
  the foot `MenuThemeSwitch`, three labelled 44px segments with no visible heading; then Crear cuenta /
  Iniciar sesión; i18n `landing.nav.menu`/`openMenu`); `sm`-`lg` the nav drops to its own
  scrollable row of 44px tabs; from `lg` one row as before. The header publishes its measured
  height as `--landing-header` (ResizeObserver) for whatever sticks below it: `/preguntas` turns
  its topic list into a sticky chip row below `lg` (its `aside` is `contents` there so the row
  can stick for the whole page). Pages switch to two columns at `md` instead of `lg` (features,
  Nosotros hero, Precios), Privacidad places rings beside the index on a tablet and the mini
  rings beside each layer title on a phone, and the hero/closing CTAs go full width on a phone.
  Platform layer (skill `mobile-native`): `index.html`'s viewport gained `viewport-fit=cover`
  (without it every `env(safe-area-inset-*)` already in `AppLayout` resolved to 0) and
  `interactive-widget=resizes-content`; `theme-color` is ONE tag rewritten to the resolved
  theme's `--background` by `ThemeProvider` (and by the pre-paint script), since the theme is
  picked in the app, not only by the OS; global CSS kills the tap highlight and text inflation,
  sets `touch-action: manipulation` on controls and `user-select: none` on buttons/summary/tabs,
  and pads `body` by the landscape notch insets. `Input`/`Select`/`Textarea` are 16px below `sm`
  (`text-base`, then `sm:text-sm`): iOS zooms into any field under 16px and never zooms back.
  Amendment (home reworked against the `.agents` design skills, 2026-10-06): the home now runs
  hero → `WhySection` (a full-width `bg-surface2` band, the sun beside the title, the three
  reasons in an asymmetric row with a short rule instead of `01/02/03`; the old `SunsetArch` was
  replaced by `StripedSun`, a striped sun behind a ridge whose bands are painted `--surface-2`, the
  band's own color) → `FeaturesSection` (TWO
  alternating rows, cards/calendar; `CoinsVignette` deleted) → `CurrenciesStrip` (one sample
  total per MVP currency via `formatMoney`, `landing.home.currencies.*`) → `ClosingCta` (the
  hero's "Crear cuenta" again, same label), so no more than two text-beside-picture blocks run in
  a row. Rules applied: hero subtitle ≤ 20 words; one eyebrow on the page (the hero's — the
  why/features eyebrows and the per-row tags are gone); the hero CTA is `primary` (teal), clay
  stays in illustrations; **no em/en dashes in any `landing.*` string** (enforced for the home by
  a test). Motion: the hero ridge plots itself once (`.ridge-draw`, a `clip-path` wipe) and
  sections use `.reveal` (CSS `animation-timeline: view()`, starts at opacity 0.25, never hidden),
  both in `styles/index.css` and off under reduced motion; `Button` gained `active:scale-[0.97]`
  app-wide. `LandingLayout` gained a skip link to `#landing-main`, and its footer dropped the stale
  "montos de estas pantallas" note (`landing.footer.sample`, gone with the product tour) for a
  tagline + privacy/pricing/FAQ links. `index.html` got Open Graph tags (no `og:image` yet).
  Same pass on Nosotros/Privacidad/Precios/Preguntas: no page repeats its own name as an eyebrow
  (Nosotros keeps only "Cómo la construimos"); every `h1` uses `bits.tsx`'s `HERO_TITLE` (one
  scale for the five pages); clay left the UI (eyebrows, last-number accents, ring 5, CTAs);
  surfaces are `rounded-2xl` with solid borders; sections use `.reveal`; sign-up is always
  `auth.createAccount` (`landing.pricing.cta` deleted). Nosotros: one hero paragraph, principles
  unnumbered with an "En la app" example each (`landing.about.principles.*.example`), status in
  pills, `ClosingCta` at the end. Privacidad: the hero index links to each layer
  (`#privacy-layer-<key>`; the 1-5 numbers stay, they ARE the ring order), layer details are
  plain blocks, "Qué no hacemos" has a visible `h2`, `ClosingCta` at the end. Precios: header
  left-aligned, reasons unnumbered. Preguntas: each question has its own anchor
  (`/preguntas#faq-minors` opens just that one; `LandingLayout` skips its scroll-to-top when the
  URL has a hash), and "Tu cuenta y tus datos" links to /privacidad.
  Amendment (overlay family, 2026-08-05): `shared/ui/dialog.tsx` and `shared/ui/confirm-dialog.tsx`
  are **gone**, replaced by `shared/ui/overlay/` (barrel `index.ts`): **`SurfaceChrome`** (the shared
  frame — header `leading`/title/description/`headerAside`/close → one scrolling body → pinned
  `footer`; its Title/Description/Close elements are INJECTED so the same chrome works under Radix and
  in a plain route), **`Modal`** (centered Radix card; backdrop is `bg-black/60 backdrop-blur-sm` —
  the blur is deliberate, a scrim alone let same-tone content behind compete with the dialog),
  **`Window`** (full-screen sheet, close control leads), **`ResponsiveSurface`** (the default: picks
  Window below `SHEET_QUERY` = 420px, Modal above — a media query, not CSS classes, because the two
  are different structures and only one is mounted), **`WindowScreen`** (the window frame WITHOUT
  Radix, for a route that becomes a screen — used by `/accounts/:id/edit` on a phone), plus two
  opinionated wrappers: **`FormSurface`** (`mode: "create" | "edit"` — edit shows the
  `UnsavedIndicator` and labels its submit "Guardar cambios"; cancel is hidden on the window form
  where the header's close is already the way out) and **`ConfirmModal`** (**always** a Modal, never a
  sheet: an alert is an interruption, may stack on top of another surface, and destructive-by-default).
  Every previous `<Dialog>` call site is now `<ResponsiveSurface>` and every `<ConfirmDialog>` is
  `<ConfirmModal>`, so ALL modals now become full-screen windows under 420px. Tailwind gained the
  `sheet: 420px` breakpoint (`max-sheet:`/`sheet:`) for the styling that stays CSS-side. A form whose
  submit lives in the window footer wires them with `formId` + `form="<id>"` (one form, one action
  bar) — see `AccountForm`'s `formId`/`hideFooter`.

  Amendment (card detail per format, 2026-08-05): `CardDetailModal` is **gone**. One content
  component, three shells: **`CardDetailPanel`** (visual tile + credit pool/available + rows
  [rol, tipo, titular, vencimiento, origen del tope] + extra-currency pools + "Movimientos de esta
  tarjeta" — count from `GET /transactions/summary?cardId=`, never folded from loaded rows, plus the
  4 most recent) is rendered by: **desktop (≥`xl`)** as an **inline accordion inside `CardsAside`**
  (one card open at a time, no overlay at all; "Editar" swaps that same block for `CardForm`, and
  expanding a card ALSO filters the movements table — `cardFilter` was lifted from `MovementsSection`
  to `AccountDetailRoute` and is shared with the aside via `onSelectCard`); **tablet** as the new
  **`Drawer`** (right-side panel, 62% width, dimmed+blurred backdrop) via
  **`CardDetailSurface`**; **phone** as a full-screen `Window` through the same component. Detail and
  edit are one surface with two modes (the chrome's new `eyebrow` prop names the mode), never stacked
  overlays. `SurfaceChrome` also gained `closePlacement` ("start" for a window's back-out control,
  "end" for a modal's/drawer's dismiss). **Not implemented on purpose:** the handoff's "Marcar
  principal" action / "Tarjeta principal" switch (the primary card is still assigned automatically —
  changing it would move the account-level `creditLimit` mirror, a backend change) and "Cuotas
  activas" (`InstallmentPlan` has no `cardId`, so it isn't derivable).

  Amendment (movement panels, specs/010, 2026-08-11): the movement **detail** and its **create/edit
  form** are both `SidePanel`s built on the new shared primitive **`shared/ui/detail-row.tsx`**
  (label left / value right, interactive variant renders a real button + chevron): amount as the
  protagonist, label/value rows, actions pinned at the foot. `TransactionDetailModal` is now a thin
  shell over **`TransactionDetailPanel`** with paged **‹ ›** in its header (`panelNavigation.ts` — the
  panel makes NO query of its own, it walks the same array the table behind it holds and asks the
  parent for the next page at the end) and Eliminar / **Duplicar** / Editar at the foot (Duplicar
  opens the create form pre-filled, dated today, via the modal's new `duplicateFrom` prop; Eliminar
  still goes through `TransactionDeleteConfirm`). `TransactionCreateModal` is likewise a shell over
  **`TransactionFormPanel`** (+ `TransferFields` for the third "Traspaso" segment) and gained
  **"Guardar y crear otro"** (`FormSurface`'s new `extraActions` slot; clears amount/description/
  category/details, keeps account and date, refocuses the amount — hidden while editing). Two
  client-side figures use `@finance/money`: **`balanceAfter.ts`** (balance after a movement) and
  **`projectedBalance.ts`** (what the account's balance becomes if the form is saved); both return
  `null` — and their row is OMITTED, never approximated — for an account with no balance
  (`CREDIT_LINE`), while a date filter is active, or when the loaded list mixes accounts. Also here:
  `apiClient` no longer forces `Content-Type: application/json` on a `FormData` body (the browser
  must set the multipart boundary), and **`src/i18n/parity.test.ts`** now enforces es/en key parity
  as a test instead of by discipline.
  **Balance after a movement comes from the API (2027-01-01, supersedes `balanceAfter.ts`, deleted):**
  `GET /transactions` and `/:id` fill the optional `Transaction.balanceAfter`
  (`transaction/application/queries/balances-after.ts`): the account's `currentBalance`
  (`CashBalanceLookupPort`) minus what its newer movements moved (`LaterCashLookupPort`, one SQL window
  per page ordered like the list; credit-card purchases count 0, as in `cashDelta`), so filters and mixed
  accounts don't matter. Null on a credit card account or with no account.

  Amendment (privacy policy in the app, logo and public-site link, 2026-11-07): **`/privacy-policy`**
  (`domains/legal/routes/PrivacyPolicyRoute`, its own lazy chunk) renders the SAME Markdown the public
  site publishes (`@finance/i18n/legal/privacy-policy.{es,en}.md?raw`) with the new web dependency
  **`marked`**, styled by `.prose-fik` (moved from the landing's `global.css` to
  `packages/ui/src/styles/prose.css`, imported by both apps), plus "Ver en mifik.cl"; reached from
  Perfil → Datos y privacidad (`PrivacyPolicySection`). In `AppLayout`, the logo (open sidebar, rail,
  phone header) is a link to the Panel ("Ir al Panel"), and the exit button ("Salir": open sidebar,
  rail, the phone's "Más" sheet) opens `app/LeaveDialog` — "Ir al sitio" opens
  `landingHomeUrl(lang)` in a NEW tab without touching the session, "Cerrar sesión" signs out.
  i18n `legal.privacyPolicy.*`, `nav.goToDashboard`, `nav.leave.*`.

  Amendment (browser errors to Sentry, 2026-11-02): `shared/lib/errorReporting.ts` reports
  uncaught errors, unhandled rejections, `RouteErrorBoundary`'s crashes and `createRoot`'s
  `onUncaughtError` to **Sentry** — only when `VITE_SENTRY_DSN` is set (empty = nothing is sent, so
  local/dev/tests never report). The SDK is lazy (`import("./sentryClient")`, which re-exports only
  `init`/`captureException`/`breadcrumbsIntegration` so tree-shaking keeps it ~31 KB gzip; importing
  `@sentry/react` itself pulls ~146 KB), loaded on `requestIdleCallback`; errors before it arrives
  are buffered. Privacy (`dataCollection` all off, no user, no replay, no tracing, no click/console
  breadcrumbs) plus `errorScrub.ts`'s `scrubEvent`/`scrubBreadcrumb` (paths only, no query/hash,
  no headers/cookies/body/user). Source maps: `vite.config.ts` generates them (`hidden`) ONLY when
  `SENTRY_AUTH_TOKEN` is set, `@sentry/vite-plugin` uploads and deletes them, and `deploy.yml`'s web
  job refuses to publish if any `*.map` is left in `dist/`. Deploy inputs: repo vars
  `SENTRY_DSN_WEB`, `SENTRY_ORG`, `SENTRY_PROJECT`, secret `SENTRY_AUTH_TOKEN`; release = the
  deployed SHA (`VITE_RELEASE`); all declared in `turbo.json`'s build `env`. Sentry is a processor
  in the privacy policy (version `2026-11-02`). Not covered: the landing and the API.

- **`apps/landing`** (specs/031, 2026-10-09) — **the public site, its own static app** (`mifik.cl`):
  **Astro 7** (`output: "static"`, `build.format: "directory"`) + `@astrojs/react` (React components
  render **at build only**, never hydrated on arrival) + `@astrojs/sitemap`; dev `@astrojs/check`,
  `@resvg/resvg-js` (`scripts/og.mjs` → `public/og/fik-{es,en}.png`). Pages
  `src/pages/[lang]/{index,about,privacy,pricing,faq}.astro` + `privacy-policy.astro` (the LEGAL privacy policy, Ley 21.719, added 2026-10-11: Markdown in `packages/i18n/legal/privacy-policy.{es,en}.md` since 2026-11-07 [shared: the app shows the same text at `/privacy-policy`, see the `apps/web` bullet], Spanish binding, English a declared translation; `Page` "privacyPolicy", slug `privacy-policy`; linked from the footer, the plain-language Privacy page and the sign-up consent; the internal draft with notes is `.compliance/docs/21719-politica-privacidad.md`); **visit statistics** (2026-10-11): Cloudflare Web Analytics added BY HAND in `PageLayout.astro` (not Cloudflare's automatic injection, which must stay off) only when `PUBLIC_CF_WEB_ANALYTICS_TOKEN` is set (deploy.yml, repo variable `CF_WEB_ANALYTICS_TOKEN`), `defer`, never on the pages an email link opens (one-time token in the URL), the 404 or the app; declared in the privacy policy; home pages carry WebSite/Organization JSON-LD (name "mifik", alternate "fik" [its name until 2026-11-07]; since 2026-10-25 the Organization also has `logo` = `/logo.png` [512×512 PNG on white, drawn by `scripts/og.mjs`], `sameAs` = the brand's live profiles [only the GitHub repo until social profiles exist], a `contactPoint` [`contacto@mifik.cl`, customer support, CL, es/en, no phone on purpose] and `founder` = Simón Sáez with his LinkedIn; the values live in `src/lib/organization.ts`, also read by a guide's `Person` author); the site's CSS is inlined (`build.inlineStylesheets: "always"`) and the logo font is a 6.5 KB m/i/f/k subset (`packages/ui/src/styles/brand-font.css`) → `/` (the Spanish home), `/en/`, `/es/pricing/`, `/en/pricing/`, … (English
  slugs in both languages, trailing slash; `lib/language.ts`'s `pagePath`/`legacyTarget`); on
  Cloudflare Pages the old `/precios`/`/nosotros`/`/privacidad`/`/preguntas` and `/es/` answer a
  **301** (`public/_redirects`, kept equal to `LEGACY_REDIRECTS` by a test). **The Spanish home IS
  the root `/`** (2026-11-07, `pagePath("es", "home")` = `/`, `src/pages/index.astro` +
  `domains/landing/components/HomeView.astro`; `[lang]/index.astro` builds only `/en/`): it used to
  be a 302 by `Accept-Language` (a Pages Function, removed with `functions/`), and Google reads the
  site's name and its sitelinks only from a home page that is the domain's root, not a redirect.
  An English browser lands on Spanish and switches with the language menu; the sitemap pairs `/`
  with `/en/` (`LOCALIZED_PAIRS`). The static
  redirect pages (`RedirectLayout`, `noindex`, keep `?query#hash`) remain only as the fallback
  where no host rules run (`astro preview`); `404.astro`; `robots.txt.ts`.
  `layouts/PageLayout.astro` writes title/description/canonical/hreflang/OG per page
  (`landing.meta.*`) and the inline pre-paint script; one React wrapper per page (`LandingPage` +
  `I18nRoot`, since Astro renders React children separately). Header/menu/footer/theme switch are
  `.astro` with plain scripts (`domains/landing/scripts/header.ts`: theme, the phone menu as a native
  `<dialog>` — the recorded exception to the overlay family —, `--landing-header`, FAQ anchors).
  **Access panel on demand** (`scripts/access.ts`): every "Iniciar sesión"/"Crear cuenta" is
  `<a href="?acceso=login|registro" data-access>`; a click (or that parameter on load) dynamic-imports
  `domains/auth/mountAccessPanel.tsx` (React + `AuthPanel`/`LoginForm`/`RegisterForm` moved from the
  app, an `AccessProvider` with the same `useAuth` shape, and only the page language's
  `app/auth/brand/common/errors/theme` strings via `domains/auth/catalog/{es,en}.ts` — Vite's
  tree-shaken JSON named exports), which signs in against the API and `location.assign`s
  `appUrl(volver)` (`PUBLIC_APP_URL + safeReturnPath(volver)`) — only after `lib/appReachable.ts`'s `isAppReachable()` (a `no-cors` GET of the app's `robots.txt`, 4 s) says the app answers; otherwise the panel shows "Iniciaste sesión, pero la app no está respondiendo" with a retry (`auth.appUnavailable.*`), and "Ir a la app" (`a[data-go-app]`, `initGoToApp`) shows `[data-app-down]` instead of the browser's error page (2026-10-11): **only a path in the URL, never a
  token** — the session is the API's `SameSite=Lax` cookies, valid because the three apps share one
  site. Registration sends `locale` = the page language (`registerRequestSchema.locale` optional,
  default `es`). **"Ir a la app"** (`scripts/session.ts`): after paint, ONE `GET /auth/session` (2 s
  timeout) → each `[data-access-slot]` is replaced by its `<template data-app-template>`; any failure
  leaves the sign-in actions. **`GET /auth/session`** (no guard, `GetSessionStatusQuery`, a
  `scope: "system"` query) always answers 200 `{ signedIn }` — access token valid and its session
  alive, or else the refresh token valid and its session alive; nothing rotated — so a signed-out
  visitor leaves no 401 in the console (Lighthouse "Recomendaciones" was 96 for that alone); it
  reads the session through the narrow `SessionStatusPort.isAlive` (`SESSION_STATUS`, same
  `PrismaSessionRepository`, like `SessionStepUpPort`). Its own catalog `src/i18n/{es,en}.json` (`landing.*`,
  parity test) merged over `@finance/i18n`. Sizes: `/es/` loads ~4.6 KB of JS (2.1 KB gzip); the panel
  adds ~51+68+5 KB gzip only when opened. Tests: `vitest` (jsdom) for scripts/forms, and
  `test/build.test.ts` over `dist/`. **The app's side:** `apps/web` has no landing any more — without
  a session every address (`/`, protected routes, unknown paths, `/login`, `/register`)
  `location.replace`s to the landing's access panel with `volver` = path+query+hash
  (`shared/lib/landingUrl.ts` + `domains/auth/components/LeaveForLanding.tsx`, navigation through the
  test seam `shared/lib/leaveApp.ts`); signing out and deleting the account end on the landing home;
  `useAuth` keeps only `user/loading/logout/refreshUser/clearUser`; `index.html` is
  `noindex, nofollow` with no description/OG. Hosting-level 301/302s, the shared registrable domain
  and re-registering dev passkeys are in `docs/PENDING.md` ("Sitio público separado").
  Amendment (UF and dólar observado pages, specs/033, 2026-10-21): four public pages,
  **`/es/valor-uf/`, `/es/dolar-observado/`, `/en/uf-value/`, `/en/dollar-rate/`** — the deliberate
  exception to "English slugs in both languages": `language.ts`'s `RATE_PAGES` (page → currency) and
  `RATE_SLUGS` (slug per language), `pagePath`/`slugOf(page, lang)` use them; the sitemap's
  `serialize` (astro.config.mjs, `RATE_PAIRS`, same table) rewrites their alternates to the real pair.
  One route, `src/pages/[lang]/[rate].astro`, plus a home block (`domains/rates/components/HomeRates.tsx`,
  React at build, after the currencies strip) and footer links on every page. New frontend domain
  **`src/domains/rates/`**: Astro components (`RateHeadline`: value of the day with two decimals via
  `formatRate`, change vs the previous recorded day, carried notice, source Banco Central de Chile (BDE) as the Bank's property;
  `RateConverter`; `RateHistory`: two SVGs drawn at build by `lib/rateChart.ts`'s `chartGeometry`
  [30 days with hollow dots on carried days, 1 year], switched by radios in CSS (`:has`), 30-day
  table in HTML, 1-year table filled by the script, native `<input type="date">` with `min` = first
  recorded day; `RateCta` = `?acceso=registro`), pure libs (`chileDay`, `rateChange`, `rateDate`
  [`?fecha=`/`?date=`, never in the canonical], `converter` [parse by page language; FULL precision,
  never rounded to the currency — unit→pesos the exact product, pesos→unit the division at
  `decimal.js`'s 20 significant digits, no exponent], `typing` [`formatWhileTyping`: thousands grouped
  on every keystroke keeping the caret, any number of decimals, a typed "." is the decimal point in
  Spanish, the lone-dot rule only for pasted text]; each field shows its sign inside it, "$" for pesos
  and dollars, "UF") and **`scripts/rates.ts`** (`initRatePage`/
  `initRatesHome`, ~7 KB: arrival refresh of the last week from the PUBLIC endpoint, again on
  `visibilitychange` on a later Chile day; date picker; converter importing `decimal.js` only on the
  first keystroke). Each page carries a JSON island `#rates-data` (its year of rows + the templates
  the script fills, `domains/rates/lib/island.ts`) and JSON-LD `WebPage` + `ExchangeRateSpecification`
  - `BreadcrumbList`; the title/description carry the value and date (`PageLayout` gained `title`/
    `description` props and a `head` slot). **Build-time data**: `src/lib/exchangeRates.ts`'s
    `buildRatesSnapshot()` reads `GET /public/exchange-rates` (last 365 days, both currencies) ONCE per
    build; on failure it builds without values ("No pudimos obtener el valor ahora", the script fills
    them in) unless **`EXCHANGE_RATES_REQUIRED=true`** (then the build fails); **`EXCHANGE_RATES_SNAPSHOT=<path>`**
    reads a JSON file instead (`test/fixtures/rates-snapshot.json`, used by CI's landing build and
    `test:build`). Both are declared in `turbo.json`'s build `env`. **Scheduled rebuild**:
    `.github/workflows/landing-rates.yml` builds and uploads ONLY the landing from `main` at 00:20 and
    12:20 UTC with `EXCHANGE_RATES_REQUIRED=true`, a separate workflow so it never moves `deploy.yml`'s
    baseline, sharing its `deploy` concurrency group (docs/DEPLOY.md §10). Local Lighthouse mobile:
    100/100/100/100 on the four pages, LCP 1,7 s. i18n `landing.rates.*`, `landing.meta.{ufValue,dollarRate}.*`.
    Amendment (guides section, specs/035, 2026-10-23): **`/es/guias/` and `/en/guides/`** (index) and
    one page per guide under them, built from an Astro **content collection** (`src/content.config.ts`,
    `glob` loader): one folder per guide, one Markdown file per language,
    `src/content/guides/<guide>/{es,en}.md` — the folder name pairs the languages and never reaches an
    address. Frontmatter, validated at build: `title`, `description` (≤ 160), **`address`** (the URL
    segment; NOT `slug`, which Astro's loader reserves as the entry id), `publishedAt`, `reviewedAt`,
    `sources[]` (`name`, `title`, https `url`, ≥ 1). `domains/guides/lib/guides.ts` (pure, tested)
    adds the set rules — one address per language, review not before publication, only `es`/`en`
    files — and a failure STOPS the build naming the file; `lib/load.ts` reads `astro:content`.
    **Publishing a guide = adding its files** (index, sitemap pair, metadata and language switch
    derive from them; `lib/sitemapPairs.mjs` reads each file's `address:` for astro.config, which runs
    before the content layer). A guide page: answer-first body (`[data-guide-body]`, class
    **`prose-fik`** — the long-form text style, extracted from the privacy policy into `global.css`),
    meta line (published · reviewed · the author, `<time>`; since 2026-10-25 "Simón Sáez, fundador de _fik_" [`guides.ts`'s `AUTHOR` + `landing.guides.authorRole`], linked to the author block on About, `/<lang>/about/#author`, and a `Person` author in the `Article` JSON-LD), a closed native `<details>` table of
    contents from the body's `h2`s (so the answer stays above the fold on a phone), sources, the
    "información general, no asesoría" notice, a "Cómo lo haces en _fik_" section in the Markdown and
    the sign-up CTA in a `[data-access-slot]`; JSON-LD `Article` + `BreadcrumbList` (index:
    `CollectionPage` + `ItemList`). No script of its own. `PageLayout`, `Header`, `LanguageMenu` and
    `MobileMenu` take an optional **`paths`** (address per language) so a guide's canonical, hreflang
    and language switch point to its pair, and a one-language guide gets no broken alternate (its
    switch falls back to the other language's index). Per-language slugs generalized as on branch 034:
    `RATE_SLUGS` → **`LOCALIZED_SLUGS`** (+ `LocalizedPage`, `isLocalizedPage`; page key `guides`),
    astro.config `RATE_PAIRS` → `LOCALIZED_PAIRS`. Links: footer of every page and a line in Preguntas
    (`landing.faq.guidesLink`). Content rules: examples use a generic issuer ("tu banco"), never a real
    institution's cycle or rate; the English version is for foreigners in Chile (local terms with the
    Spanish name in parentheses); "how in fik" is text steps, no app screenshots; the owner reviews a
    guide before it is merged. First guide: "Fecha de cierre y fecha de pago de la tarjeta de crédito" /
    "Credit card closing date and payment due date in Chile" (sources: CMF statement page, SERNAC's
    D.S. 44/2012 page, D.S. 75/2025 in the Diario Oficial — the new credit-card information regulation,
    in force 2028-02-06). Local Lighthouse mobile on the index and both guides: 100/100/96*/100,
    LCP 1,5 s, CLS 0 (*the local session probe only). i18n `landing.guides.*`, `landing.meta.guides.*`.
    Amendment (footer by columns + AI resources, 2026-10-25): the footer (`Footer.astro`) is a grid —
    logo + slogan + tagline, then **Indicadores** (UF, dólar), **Aprende** (the 4 newest-reviewed
    guides by their required frontmatter `shortTitle`, ≤ 32 chars, + "Todas las guías"; on a phone
    Indicadores and _fik_ sit side by side and Aprende goes below at full width) and **_fik_** (Nosotros, Precios, Preguntas), and a bottom bar
    "© <year> fik" · Privacidad y datos · Política de privacidad · "Para asistentes de IA"
    (`landing.footer.*`). **`/llms.txt`** (llmstxt.org, `src/pages/llms.txt.ts`) and the page
    **`/<lang>/ai/`** (page key `ai`, `src/pages/[lang]/ai.astro`: the same text with "Copiar" and a
    link to the file) come from ONE builder, `domains/llms/lib/build.ts` (`buildLlmsText`: a
    hand-written English fact list in `llmsText.ts` — keep it true to the product —, every public page
    in both languages from its own `landing.meta.*`, the guides, and today's UF/dollar from the
    build's snapshot). **Every guide has "Recursos para IA"** (`GuideAiTools.astro`, below the meta
    line): "Copiar página para LLMs" (the Markdown as a JSON island, copied by
    `domains/llms/scripts/copy.ts`; the button is hidden until its script runs) and "Mostrar como
    Markdown" → `<guide path without slash>.md` (`[slug].md.ts`), both from
    `domains/guides/lib/markdown.ts`'s `guideMarkdown` (title, summary, URL, dates, author, body,
    sources, notice), so they are the same text (build test). A guide therefore has ONE script of its
    own (the copy button) and still reads complete without JavaScript (FR-010). The first guide was
    revised (2026-10-25) against the decrees' texts: the due-date shift on a non-business day already
    applies under D.S. 44 (art. 3 num. 36), not only from D.S. 75; "total facturado" vs "total a
    pagar" (devengado) explained; the minimum payment follows **CMF NCG 537** (in force for banks and
    non-bank issuers since 2026-06-04: 100% of interest, fees and charges + 5% of the rest; interest-free
    instalments move into the full part 25% every 6 months until 2028-06-04; an issuer may waive it at
    most 2 months in a row if the debt is repaid within 24 months), which supersedes D.S. 44's
    "not below the period's interest" floor. Guides that touch the minimum payment must cite NCG 537.
    Amendment (editorial policy, 2026-10-25): **`/es/como-escribimos/` and `/en/how-we-write/`** (page
    key `editorial`, another `LOCALIZED_SLUGS` entry; route `src/pages/[lang]/[editorial]/index.astro`,
    text in `src/editorial/how-we-write.{es,en}.md`, same pattern as the privacy policy): who writes the
    guides, the official sources, the review cadence — **when a rule a guide covers changes, and at
    least once a year** —, general information not advice, independence (no bank pays, no ads) and how
    to report a mistake (`contacto@mifik.cl` or a GitHub issue). Linked from every guide's meta line
    (`[data-guide-editorial]`, `landing.guides.editorialLink`), the footer's _fik_ column (after Nosotros) and
    `/llms.txt`. Keep the published cadence true: a guide past a year without review must be reviewed.
    Amendment (Lighthouse pass on the app, 2026-10-09): measured on the production build, mobile
    profile, signed in. **Language:** only Spanish ships in the entry bundle — `apps/web/src/i18n`
    builds its own instance with `es.json` and `setLanguage(lang)`/`loadLanguage(lang)` fetch the
    other catalog through `@finance/i18n/src/load.ts`'s `loadCatalog` (its own chunk); the
    importer's lazy chunk also loads English (it reads names in both); test setup adds English up
    front. **`AuthProvider` now applies `user.locale` before the splash leaves** — the app used to
    start in Spanish whatever the account said (only Preferences switched it), so a sign-up from
    `/en/` landed in Spanish. **Startup:** `main.tsx` calls `primeSession()` (`/auth/me` starts
    before React renders) and `preloadPage(location.pathname)` (`lazyPages.ts`'s `PAGE_CHUNKS`: the
    shell and the page's chunk download while the session is asked); `vite.config.ts` adds a
    `preconnect` to `VITE_API_URL`'s origin; `public/robots.txt` allows crawling on purpose (a
    crawler must fetch a page to see its `noindex`). **API:** responses are gzip-compressed
    (`compression`, `infra/http/compression.ts`'s `useCompression`, in `main.ts` — an e2e that
    builds its own app doesn't need it): `GET /transactions` 221 KB → 14 KB. **Layout shifts:**
    Savings waits for its summary too and reserves the subtitle line (CLS 0.30 → 0); Installments
    reserves its subtitle; the Movimientos KPI strip renders one cell per currency of the person
    (`preferredCurrency` + `extraCurrencies`, "Sin movimientos" when a currency has none) from the
    first paint (CLS 0.15 → 0) — since 2026-11-19 ONE card with the period said once in its header
    and a column per currency from `lg`, stacked rows below it. **A11y:** the Movimientos/Deudas filter selects have
    names (`transactions.filters.accountLabel`/`cardLabel`, `debts.filters.statusLabel`) and the
    MonthPicker button is named by its visible month + an sr-only "Elegir mes". **Type size:** every
    `text-[10px]`/`[10.5px]`/`[11px]`/`[11.5px]` is now `text-xs sm:text-[Npx]` (12px on a phone,
    unchanged from `sm`). Result: Accessibility 100 on every screen, CLS ≤ 0.03, Performance 69–77
    (LCP ~5 s on the throttled mobile profile, mostly the data waterfall). A Lighthouse run against
    `vite preview` in VS Code can report "charset too late": the Console Ninja extension injects a
    script ahead of `<meta charset>` — not the build.
- **Guía de uso "Cómo usar mifik"** (spec 043, 2026-11-21): source-only package **`@finance/help`**
  (`packages/help`). One Markdown page per app section and language, `pages/<section>/{es,en}.md`
  (13 sections: `HELP_SECTION_IDS` in `@finance/contracts/help-sections`, zod-free): frontmatter
  `title`/`description` (≤ 160), the five `##` `{#purpose}`/`{#overview}`/`{#how}`/`{#good-to-know}`/
  `{#related}` in that order, every `###` with its own `{#id}` (same ids in es and en), screenshots as
  `![alt](shot:<section>/<name>)` and links between pages as `[x](help:<section>#<anchor>)`; raw HTML,
  other images and other protocols are refused naming the file (`src/parse.ts`). Screenshots live in
  `shots/<section>/<name>/{desktop,phone}-{light,dark}.webp` + `shots/manifest.json` (sizes), taken by
  **`pnpm help:shots [section…]`** (`scripts/capture.mjs` + `shots.config.mjs`; dev-only deps
  **`playwright`** + **`sharp`**; Chromium once with `pnpm --filter @finance/help exec playwright install
chromium`): it signs in as the DEMO account (RUT 123456785) against the app on localhost only,
  desktop 1280×800 / phone 390×844 @2x, light and dark, clock stopped at `fixedTime`, WebP q80; a
  re-run with the same data leaves no diff. **Never run it against a database with real people's
  data**: use a seeded database (e.g. `docker compose -f docker-compose.test.yml up -d` on 5433 +
  `migrate deploy` + `prisma:seed`, API started with that `DATABASE_URL`). ONE renderer
  (`renderHelpBody`, `marked`) for both surfaces, only the `help:` hrefs differ; a screenshot is a
  `<figure class="help-shot">` with a light and a dark `<picture>` (phone `<source>` up to 639px),
  `packages/ui/src/styles/help.css` hides the other theme's, so one variant downloads. The renderer also gives the page its structure for the
  stylesheet (2026-12-20): every `##` is a `<section class="help-section help-section--<id>">`, each `###`
  of `{#how}` is a `<div class="help-topic">` (a numbered step card, CSS counter in `help.css`, which also
  draws `{#purpose}` as a callout) and a screenshot's alt text is its visible `<figcaption>`. Entries:
  `@finance/help` (registry: `HELP_SECTIONS`, `HELP_SCREENS` = screen → section#anchor, neighbours;
  light, what the shell imports), `/render` (parser, renderer, screenshots, catalog), `/lazy`
  (`loadHelpPage`, app: one chunk per page), `/site` (`helpCatalog`, public site: every page at build,
  verified as a set — a missing translation/variant/anchor or an orphan screenshot throws naming the
  file, failing `pnpm test` and the site build) and `/slugs.mjs` (slugs + `helpSitemapPairs` for
  astro.config). **Site**: `/es/ayuda/`, `/en/help/` (`LOCALIZED_SLUGS.help`) and one page per section
  (`src/pages/[lang]/[help]/{index,[section]}.astro`; JSON-LD CollectionPage/TechArticle; CTA in a
  `data-access-slot`; no script of its own), footer link, `/llms.txt`. **App**: `/help` and
  `/help/:section` (`domains/help/routes/HelpRoute`, two panes from `HELP_PANES_MIN_WIDTH` 720),
  nav item "Cómo usar mifik" above "Ayuda y sugerencias" (sidebar, rail, "Más"); a **"?"**
  (`HelpButton screen=…`, `PageHeader help=…`) on every section and on the account detail tabs/edit,
  Profile subsections, a custom column's detail and the wallet, opening `HelpPanel` (a `SidePanel`
  from `HelpPanelProvider` in `AppLayout`, at the screen's anchor, URL untouched; `help:` links open
  inside it with "volver"); `HelpArticle` is loaded with `React.lazy` so `marked` and the screenshot
  URLs never reach the first load. A soft dot marks a section whose guide the person hasn't opened:
  **`User.helpSeenSections`** (`text[]`, migration `20261121024237_help_seen_sections`) +
  **`POST /auth/me/help/seen`** `{section}` (204, `auth.markHelpSeenRequestSchema`, form (a): ONE
  conditional `array_append` UPDATE via `UserRepositoryPort.addHelpSeen`, never a saved aggregate),
  `CurrentUser.helpSeen` (optional); optimistic in the web, a failed save lets the dot return. The
  first-steps card has "Cómo funciona" for the pending step; "Descargar mis datos" includes the guides
  seen. `helpCoverage.test.ts` fails when a screen loses its "?" or a nav destination has no guide
  (`HELP_EXCLUDED_NAV`). i18n `help.*`, `nav.help`, `landing.help.*`, `landing.meta.help.*`.
- **Novedades by version** (spec 038, versions 2026-11-03): what changed, written for people, in
  `packages/release-notes/releases/<slug>/{es,en}.md` (no date in the folder or the file; `commits:`
  in es.md lists the feat/fix it covers, checked on every push to main by `scripts/check.mjs`). A
  **version** is one production deploy that published records, `v1.N` (v1.0 = the 2026-10-10 launch,
  without records, so the first is v1.1): deploy.yml's `release-tag` job tags the deployed commit
  `v1.N` with Chile's day in the subject when everything went well and records no tag has yet were
  published (never on a manual run of one part). `scripts/versions.mjs` reads the tags (a record
  belongs to the first tag whose tree has it; untagged ones are the next version, dated
  `RELEASE_DATE` or today in Chile; `RELEASE_VERSIONS_SNAPSHOT=<json>` replaces git for the built-site
  tests) and `vite-plugin.mjs` hands them to the builds as `virtual:fik-release-versions` (web and
  landing checkouts in deploy.yml/landing-rates.yml use `fetch-depth: 0`). Site: `/es/novedades/` shows
  ONLY the newest version beside the index of versions, each older one at `/es/novedades/v1-1/`
  (`[releaseNotes]/[version].astro`, sitemap pairs from the tags). App `/whats-new`: versions list beside
  the chosen one (`?version=1.1`; chips above it below `RELEASE_NOTES_PANES_MIN_WIDTH` 720), "Nueva" on
  versions newer than what was seen on arrival. The account keeps the newest version seen,
  `User.releaseNotesSeenVersion` (`POST /auth/me/release-notes/seen` `{version}`, numeric compare, only
  forward; migration `20261102120000_release_notes_seen_version`). `pnpm release-notes:versions` prints
  them. **Each version has a title** (2026-11-15) in `packages/release-notes/releases/versions.json`
  (`{ "1.4": { "es": "…", "en": "…" } }`, one sentence for what the whole deploy brought): it is the
  version's heading in the app and on the site ("v1.4" becomes a label above it) and shows in the
  versions list. `check.mjs` refuses the push/CI on main while the version being deployed (records
  in no tag) has none (`missingVersionTitle`); without one a version still renders as `v1.N`.
- **`packages/`** — `contracts` (zod schemas + inferred types = the API contract; one module per domain; built to dist CJS + `import` condition → src for Vite; zod-free entry points `@finance/contracts/http` [`API_BASE_PATH`, `IDEMPOTENCY_HEADER`], `@finance/contracts/auth-rules` [RUT check digit, age, guardian threshold] and `@finance/contracts/exchange-rate-rules` [`isCarried`, `rateOn`, specs/033] for pages that must stay small), `money` (`decimal.js`: money helpers, `equalPrincipalSchedule`, interest; `@finance/money/rate-format` = `formatRate`/`formatRateChange`/`formatPercentChange` with no `decimal.js`, specs/033), `config` (shared `tsconfig.base.json`), and three **source-only** packages (specs/031) imported by path: **`ui`** (Tailwind preset, `src/styles/fik.css` tokens, `prepaint.mjs` theme script, `breakpoints.ts`, `src/shared/{ui,lib}` primitives incl. the overlay family and `DateField` — the app's own calendar, moved from `apps/web` on 2026-10-14 so the sign-up's birth date uses it too [`max`, `openTo="years"`, `defaultMonth`, `todayShortcut`, `variant="bare"`; Escape closes the calendar, never the dialog around it], `ThemeProvider`), **`client`** (`configureClient({baseUrl})`, `apiFetch`/`ApiRequestError`/`resetAuthRefresh`, `authApi`, `passkeyApi`, WebAuthn helpers, `safeReturnPath` — the ONE return-path rule) **`i18n`** (the shared es/en catalogs, `createI18n`, `LANGUAGES` in `src/languages.ts`, parity test) and **`help`** (the usage guide, spec 043, see its bullet). One-way deps: `apps → packages`; `api ↛ web/landing`; `web ↛ landing`; `landing ↛ web/api/db`; `packages ↛ apps` (enforced by `check:boundaries`).
- **Auth:** backend issues **JWT access+refresh tokens in httpOnly cookies** (`domains/auth`); every auth cookie is `Secure` unless ALL `CORS_ORIGIN` origins are plain `http://` on loopback (`origins.config.ts`'s `requiresSecureCookies`, 2026-10-10) — secure by default, never tied to `NODE_ENV`, so a deployment that forgets `NODE_ENV=production` still sends them over HTTPS only; `JwtAuthGuard` validates the access cookie **and** (per-request DB check) that the account's `status` is still `ACTIVE`, rejecting `DISABLED` accounts (`ACCOUNT_DISABLED`) even with an otherwise-valid token. Every endpoint is scoped to the authenticated `userId`. The frontend `AuthProvider`/`useAuth` + `RequireAuth` gate routes.
  - **profile** (specs/008, folded into the `auth` domain — no separate backend module, `User` already lives there): `User` gains `preferredCurrency` (CLP/USD/CLF — las tres del MVP; `CLF` es la UF), `locale` (es/en), `dateFormat`, `theme` (dark/light/system — same preference the sidebar `ThemeToggle` controls, now persisted per-user in addition to `localStorage`), `status` (`UserStatus`: ACTIVE/DISABLED), `createdAt` (→ contract's derived `memberSinceYear`). Endpoints: `PATCH /auth/me` (name/email, unique-email race guarded by catching Prisma `P2002` in addition to the pre-check), `POST /auth/me/password` (current+new, bcrypt), `PATCH /auth/me/preferences`, `POST /auth/me/deactivate` (requires re-entering the password; soft-disables the account — no data is deleted; clears cookies like `logout`). Frontend: new `domains/profile` (route `/profile`, reached by clicking the sidebar user block), `ThemeSync` component reconciles the shared theme preference between `localStorage` and the backend. New error codes `INVALID_CURRENT_PASSWORD`, `ACCOUNT_DISABLED`. 2FA switch + the 3 notification switches shown in the design are **intentionally inert** (local UI state only, no backend capability yet).
    Amendment (personal info): `User` also gains `countryId` (FK → `Country`, `onDelete: SetNull`), `addressStreet`/`addressCity`/`addressRegion`/`addressPostalCode` (all free text), `birthDate`, `identifierType` (`IdentifierType`: RUT/DNI/PASSPORT/OTHER) + `identifierValue`. All optional, purely informational (no billing/KYC flow consumes them yet). `identifierValue` is check-digit validated (`isValidRut`, módulo 11) only when `identifierType === "RUT"` — other types have no universal format to validate. The contract exposes both `birthDate` (ISO date string, for the edit form) and a derived `age`; the Profile view only ever renders `age` (hiding the exact date is a UI choice, not an API one). `packages/contracts` gained its own Vitest suite (`"test": "vitest run"`) for this validator — it previously had none.
    Which `identifierType`(s) a country supports is **data, not a fixed global list** — a country may
    support more than one (e.g. a national id + passport): `CountryIdentifierType` (table
    `country-identifier-type`, mirrors `CountryCurrency`'s shape) joins `Country` ↔ `IdentifierType`
    with an `isPrimary` flag. `identifierTypeSchema` moved to `reference` (it's reference/lookup
    vocabulary, not auth-specific); `reference.Country` now also exposes `identifierTypes` (primary
    first). The web edit form derives its identifier-type options from the selected country
    (falling back to all types when no country is set, e.g. pre-existing data) instead of a
    hardcoded list. Seeded: CL→RUT+PASSPORT, AR/CO/PY/PE→DNI+PASSPORT, PR→PASSPORT+OTHER.
    Amendment (full profile redesign, `design_handoff_financeapp/prototypes/Perfil.dc.html`): `User`
    also gains `phone`, `hideBalances` (real — masks amounts via the new `domains/profile/components/
MaskedAmount.tsx`, wired into `NetWorthCard`/`AccountVisualCard`; **partial coverage**, not every
    money label app-wide — see `docs/PENDING.md`), `monthlyBudgetTarget` (money,
    `moneyString`/`moneyToString`), `billingCycleStartDay` (1-28, not yet wired into any "this month"
    calculation), `extraCurrencies` (`String[]`, a selection with **no live FX conversion**),
    `budgetAlertThreshold` (%, drives the Notifications threshold slider, no real alert sent).
    New shared primitive `shared/ui/collapsible-section.tsx` (closed by default) — all Profile config
    sections are now collapsible accordions. New sections: `AccountStatusSection` (completeness ring —
    reflects whether email/identifier/phone are filled in, NOT real verification; profile photo is
    always incomplete, no upload capability), `FinancialCustomizationSection`, `PlanBillingSection` and
    `DataPrivacySection` (both **pure placeholders** — fixed example data, every action a no-op:
    billing/plans, open-banking bank sync, data export, and automated backup are out of scope, no
    infra exists). `SecuritySection` also gained a disabled passkey (WebAuthn) row and a local-only
    example sessions/devices list (no real session tracking exists — auth is still stateless JWT).
    Every non-functional piece introduced by this amendment is catalogued in
    `docs/PENDING.md` — consult it before assuming any of the above is wired to a
    real backend.
    Amendment (two placeholder sections removed, "Eliminar cuenta" moved, 2026-09-25):
    `PlanBillingSection` ("Plan, uso y facturación" — example usage numbers, a disabled "Ver Pro"
    upsell, a fake payment method and invoice history) and the "Bancos vinculados" list inside
    `DataPrivacySection` (example banks with local-only sync switches, a disabled "Vincular otro
    banco") are **deleted** — both showed limits, plans or connections that don't exist, and the
    billing format itself isn't decided yet (see `docs/PENDING.md`'s new "Monetización" section,
    which records the paid-plan assumptions explored on the Precios canvas so they're not lost, but
    keeps them out of any UI until a real decision is made). `DataPrivacySection`'s title dropped
    "conexiones" to match (`profile.dataPrivacy.title`). `PlanBillingSection.tsx` and every
    `profile.billing.*`/`dataPrivacy.{linkedBanks,synced,paused,linkAnother}` i18n key are gone; the
    `ProfileCard`'s "Plan personal" badge (a fixed label, no billing model behind it either) is
    unaffected. Separately, `DangerZone`'s "Cerrar sesión" button is gone — signing out already
    lives in the sidebar's user menu, so the profile page doesn't repeat it — and "Eliminar cuenta"
    moved to `ProfileRoute`'s **left** column (with `AccountStatusSection`, from `lg`; it renders in
    the right column's end on a phone, so a destructive action isn't the first thing there).
    Amendment (Perfil as settings sections with a protection summary — specs/029, 2026-10-06,
    supersedes the layout described in the amendments above): the seven collapsed accordions are
    gone. `/profile` is a parent route (`ProfileLayout`) with children `index` (Resumen),
    `personal`, `security`, `preferences`, `privacy` and `*` → `/profile`
    (`domains/profile/routes/profileRoutes.tsx`, shared by `router.tsx` and the tests; each child
    has its own tab title). `ProfileLayout` picks its shape by its OWN width (`useElementWidth` vs.
    `PROFILE_PANES_MIN_WIDTH` = 820): two panes or one column. Two panes (hierarchy "A+C", canvas
    "fik · Perfil, jerarquía", 2026-10-06): a page header (`ProfileIdentity variant="header"`:
    "Perfil" + name · email · stats on one line), then a text-only secondary index
    (`ProfileSectionNav variant="panel"`: grouped "Tu cuenta / App / Privacidad", status line and
    pending count, no icons, the open section marked by a 2px left bar so it doesn't compete with
    the app sidebar) beside the section, capped at 760px, the whole block centred (max 1040px); section titles are `text-xl`. Or one column
    (start view = identity + `ProfileSummary showQuickSettings={false}` + the section list; each
    section its own screen with a "volver" link to `/profile`). Opening a section focuses its `h1`.
    `ProfileSummary`: protection as 3 fixed-order stages (password → passkey → two-step;
    `isPasskeySupported()` in `shared/lib/webauthn.ts` makes the passkey "not available on this
    device" and moves the next step on), contact details out of 3 (email, identity, phone — never
    the photo; actions link to `/profile/personal?edit=<field>`, which opens that row and then drops
    the parameter), up to 3 open sessions (current first, "y N más") and quick theme/hide-balances
    settings. Next-step and session actions link to anchors in Security (`#password`,
    `#two-factor`, `#passkeys`, `#sessions`, scrolled to and focused on arrival). All of it is
    derived by pure functions in `domains/profile/lib/profileStatus.ts` (`protectionStages`,
    `nextProtectionStep`, `contactCompleteness`, `sessionsPreview`, `sectionStatuses`), used by the
    summary, the section list and the start view alike (`hooks/useProfileStatuses`). An unsaved
    edit in Información personal blocks in-app navigation with `useBlocker` + "¿Descartar cambios?"
    (`ConfirmModal` gained `cancelLabel`); a reload or a closed tab discards silently — no
    `beforeunload`, by decision. The theme is `shared/ui/theme-segmented.tsx` (Claro / Oscuro /
    Sistema, 44px, also used by the landing's phone menu); Preferences is two blocks ("Apariencia e
    idioma", "Monedas y montos" with `FinancialCustomizationSection`'s rows); Datos y privacidad is
    `ConsentHistorySection` + `DangerZone` as its own destructive block. **Removed**:
    `NotificationsSection`, `DataPrivacySection`, `AccountStatusSection`, `ProfileCard` (→
    `ProfileIdentity`, now with this month's movements), `ProfileRoute`, and their i18n keys
    (`profile.notifications.*`, `profile.dataPrivacy.*`, `profile.accountStatus.*`, `profile.plan.*`,
    `profile.preferences.darkTheme`); what doesn't exist yet is listed in its own group
    as a non-link row "· Próximamente" (`PROFILE_COMING_SOON` in `lib/profileSections.ts`: today only
    Notificaciones, in App; the global "Próximamente: …" line and the profile photo were dropped
    2026-11-07). `buttonClasses` lives in `shared/ui/button-classes.ts` (a `Link` that
    reads as a button). Profile tests needing the URL use `domains/profile/testing/renderRouted`.
    Frontend only: no API, schema or contract change.
    Amendment (`dateFormat` removed, 2026-09-18): the "Formato de fecha" preference
    (`DD/MM/YYYY`/`MM/DD/YYYY`/`YYYY-MM-DD`) is **gone** — column, contract field,
    `PATCH /auth/me/preferences` support and the `PreferencesSection` selector all
    removed. It was persisted and editable since specs/008 but **no date display
    anywhere in the app ever consulted it**: every date is rendered via
    `toLocaleDateString(i18n.language, …)`, driven by `locale` (es/en), not by this
    field — an audit found the gap, and rather than wire ~6 call sites to a second,
    narrower date-format concept the product decision was to drop the dead
    preference instead. `preferredCurrency`/`locale`/`theme` are unaffected.
    Amendment (real account deletion + consent trail, compliance-cl follow-up, 2026-09-20):
    `POST /auth/me/deactivate` (soft-disable, `User.status: DISABLED`, nothing ever actually
    deleted) is **gone**, replaced by **`POST /auth/me/delete-account`**
    (`DeleteAccountCommand`/`DeleteAccountHandler`), which requires the current password AND an
    explicit **`keepHistory: boolean`** choice — a checkbox in `DangerZone.tsx`, unchecked
    (`false`) by default:
    - **`keepHistory: false` (hard delete)**: `UserRepositoryPort.deleteWithTx` runs
      `prisma.user.delete()` — every table's existing `onDelete: Cascade` on its `userId` FK
      (bank accounts, transactions, sessions, passkeys, everything) removes itself. This is a
      genuine Ley 21.719 Art. 11 supresión, no anonymization gray zone.
    - **`keepHistory: true` (anonymize, opt-in)**: `User.delete()` scrubs every PII field
      (name/email/passwordHash/phone/address/birthDate/identifier/MFA) to null and sets
      `deletedAt` — financial rows (BankAccount, Transaction, Debt, …) stay linked under the
      SAME `userId`, on the theory that once the owning `User` carries no identifying field
      they're anonymized history, not personal data. Security artifacts that would let someone
      back in (Session, Passkey, MfaRecoveryCode) are hard-deleted either way via new
      `deleteAllForUserWithTx` methods on their ports — anonymizing never leaves a live
      passkey/session lying around. **Documented, not fully resolved, legal gray zone**: keeping
      the same `userId` correlating dozens of financial rows is arguably seudonimización, not
      true anonymization (re-identification by behavioral pattern isn't structurally
      impossible) — this was an explicit product trade-off, not a compliance sign-off.
      **Superseded (2026-10-14): deleting the account ALWAYS deletes everything.** The
      `keepHistory: true` path is gone — what it kept (account numbers, free text naming third
      parties, debt titles, a re-identifying pattern) was pseudonymized personal data with no legal
      basis once the person asked to be deleted. `DeleteAccountHandler` only runs
      `deleteWithTx` (cascade) + the deletion log (`keepHistory` always `false`, column kept);
      `deleteAccountRequestSchema.keepHistory` is now optional and IGNORED (accepted so a cached app
      keeps working during a deploy; the web still sends `false` for an older API — drop both later).
      `DangerZone` lost its switch (i18n `profile.danger.keepHistory*` removed); the published privacy
      policy §5 says so (`CURRENT_PRIVACY_POLICY_VERSION` = `2026-10-14`). The 18-year guardian
      threshold below is kept on purpose: the strictest possible, an accepted risk.
      Two new table-domains, both minimal (no `presentation/` of their own — composed into
      `user`'s own `AuthController`/handlers, same treatment as `mfa-recovery-code`/`passkey`):
    - **`consent-record`**: one row per explicit, versioned consent (Ley 21.719 Art. 16
      reinforced consent — this app's financial data is "situación socioeconómica", sensitive
      under Art. 2 letra g), so a bundled "accept the terms" checkbox isn't enough).
      `RegisterHandler` now requires **`sensitiveDataConsent: z.literal(true)`** in
      `registerRequestSchema` (an unchecked/omitted checkbox fails validation outright, no
      silent default) and records a `ConsentRecord` row (`type: SENSITIVE_DATA_PROCESSING`,
      `policyVersion` = a server-defined date-string constant in
      `user/application/privacy-policy-version.ts`, never client-supplied) in the same
      registration flow. `onDelete: Cascade` — a hard delete removes it with everything else; it
      survives `keepHistory: true` (not more identifying than any other row already kept there).
      `GET /auth/me/consents` + a read-only "Mis consentimientos" list in Perfil
      (`ConsentHistorySection.tsx`) expose it.
    - **`account-deletion-log`**: write-only compliance evidence that a deletion request was
      received and honored — deliberately **no FK to `User`** (for a hard delete the `User` row
      is gone by the time this writes) and **never a raw identifier**: `identifierHash` is an
      HMAC-SHA256 of whatever RUT/DNI the account had at request time, keyed by
      **`IDENTIFIER_HASH_SECRET`** (new required env var, shared with the minor-guardian
      amendment below — `infra/config/identifier-hash.config.ts`) — captured from the aggregate
      BEFORE `User.delete()` scrubs it. Honestly documented limitation: a RUT's keyspace is
      small (~8 digits + check digit), so this resists casual DB inspection, not a targeted
      brute force by anyone who also holds the secret — proof-of-occurrence, not a vault. No
      API surface; written inside `DeleteAccountHandler`'s own transaction only.
      Amendment (minor guardian authorization, 2026-09-20): closes compliance-cl hallazgo #2 (a
      minor could register with no age control at all) WITHOUT gating registration to adults —
      Ley 21.719's reinforced regime for minors just needs a different consent mechanism, not a
      ban. `registerRequestSchema` gains **`birthDate`** (now required at registration, not left
      for later in Profile — the threshold below can't be evaluated without it from day one) and
      an optional **`guardianAuthorization`** block (`name`, `identifierValue`, `relationship`:
      MOTHER/FATHER/GUARDIAN/OTHER, `accepted: z.literal(true)`), enforced by a cross-field
      `.refine()`: **`calculateAgeFromBirthDate(birthDate) < MINOR_GUARDIAN_THRESHOLD_AGE (18)`**
      requires `guardianAuthorization` to be present — both exported from `@finance/contracts`'
      `auth` module so the API's validation and the web registration form (deciding whether to
      show the guardian block) can never disagree. `RegisterHandler` records the guardian's
      authorization as a SECOND `ConsentRecord` (`type: MINOR_GUARDIAN_AUTHORIZATION`, in addition
      to — never instead of — the titular's own `SENSITIVE_DATA_PROCESSING` consent), on new
      nullable `ConsentRecord.guardianName`/`guardianIdentifierHash`/`guardianRelationship`
      columns: name/relationship in the clear (shown in "Mis consentimientos"), the guardian's own
      RUT/DNI only as an HMAC via the same `hashIdentifier`/`IDENTIFIER_HASH_SECRET` the
      account-deletion log uses (the config module was renamed
      `account-deletion.config.ts` → **`identifier-hash.config.ts`** to reflect the shared use —
      never the guardian's raw identifier, a third party who isn't even the app's user).
      **Honestly documented limitation, not solved and not solvable without a KYC flow this MVP
      doesn't have**: this is declarative, not identity-verified — nothing confirms the person
      filling the guardian block is really the parent/tutor, the same residual risk every
      consumer app without document/biometric verification carries. `MINOR_GUARDIAN_THRESHOLD_AGE
= 18` (Chile's mayoría de edad) is a working assumption from compliance-cl's own generated
      docs, **not independently verified against the statute's exact text for this specific
      threshold** — flagged for legal review before relying on it in production. Web:
      `RegisterRoute.tsx` computes the same age client-side to reveal the guardian block live as
      `birthDate` is typed (never trusted as the actual gate — the server re-validates
      regardless); `ConsentHistorySection.tsx` shows the guardian's name/relationship (never the
      hash) alongside the reinforced-consent row it accompanies.
      Amendment (login by RUT, not email, 2026-09-20): product decision — Chilean convention, same
      as most Chilean banking apps. **`email` no longer authenticates anything** — it stays on the
      account purely for contact/notifications. `loginRequestSchema` and
      `startPasskeyLoginRequestSchema` (the passkey "narrow to this account" field) both take
      **`identifierValue`** (the titular's own RUT) instead of `email`; `registerRequestSchema`'s
      `name` also became mandatory in the same pass (previously optional) — a titular now always
      provides name + RUT + email + password + birthDate at registration, no optional fields left
      among those five. `User.identifierValue` gained a **`@unique`** constraint (it's now a login
      credential, same uniqueness guarantee `email` already had) — normalized (no dots/dash,
      uppercase K, via `auth.normalizeRut`) at the Prisma adapter boundary on every write (create
      AND profile-edit update), so "12.345.678-5" and "123456785" always resolve to the same row
      regardless of which format was typed at registration vs. login. New
      **`IdentifierTakenError`**/`IDENTIFIER_TAKEN` (409) mirrors `EmailTakenError`; the Prisma
      adapter's P2002 handling now inspects `err.meta.target` to throw the right one of the two
      instead of always assuming email. `UserRepositoryPort` gained **`findByIdentifierValue`**
      (what `LoginHandler`/`StartPasskeyLoginHandler` resolve an account by now, replacing
      `findByEmail` for those two flows only — `findByEmail` itself is untouched, still used
      wherever email uniqueness/lookup is genuinely about email, e.g. registration's own duplicate
      check). Web: `LoginRoute.tsx`'s email field became a RUT field (`auth.rut` i18n key,
      `autoComplete="username webauthn"` unchanged since it's still the login identifier slot);
      `RegisterRoute.tsx` gained a mandatory RUT input for the titular (distinct from the
      guardian's own, already-existing RUT field — i18n keys `auth.guardian.name`/
      `auth.guardian.identifierValue` were reworded "…del tutor"/"Guardian's…" once both a titular
      and a guardian RUT field could appear on the same screen, to keep placeholders unique for
      both users and tests). No change to MFA (`login/mfa-verify`, still keyed off the pending
      token's `sub`, never an identifier field) or to the discoverable/"usernameless" passkey path
      (still resolves purely from the WebAuthn credential, never an identifier at all).
      Amendment (login lockout + access panel fixes, 2026-10-06): password login is rate-limited
      like the second factor — `LoginHandler` checks the password on the user row locked with
      `findByIdForUpdateWithTx` inside one `$transaction`, counting into new
      `User.loginFailedAttempts`/`loginLockedUntil` (separate from the MFA counter); 5 wrong in a
      row (`application/login-lockout.ts`) lock it for 15 minutes with **`LOGIN_LOCKED`** (429),
      the right password included; a success resets it (and writes only if something changed).
      Failed attempts log only the RUT's last 4 characters (`maskRut`). Web, same pass:
      `errors.INVALID_CREDENTIALS` says "RUT o contraseña" (it said "correo"); a passkey ceremony
      that doesn't finish (closed prompt or no passkey on the device — the browser reports both as
      `NotAllowedError`, so one copy covers both) shows an informational
      `auth.passkey.notCompleted` instead of "wrong credentials"; "¿Olvidaste tu contraseña?" opens
      an honest note (superseded by specs/032: it now sends a recovery link to the typed RUT);
      `LoginForm` reports success once (`reportSuccess`, guarded). `RegisterForm`: a failed submit
      focuses the first problem in screen order (the submit lives in the panel's footer); the
      consent and the guardian authorization show their error on their own `CheckCard`, whose
      checkbox is now named by its title and DESCRIBED by its full text; `IDENTIFIER_TAKEN`/
      `EMAIL_TAKEN` land on their field, the RUT one with an "Iniciar sesión →" switch (RUT kept);
      the symbol is a hint outside the password checklist; the birth date is read as a LOCAL date
      (`parseLocalDate`/`localIsoDate` in `auth/lib/validation.ts`) so the minor check and the
      `max` don't slip a day in Chile. The register button is `primary` (teal).
      Compliance posture this closes (see `.compliance/RESUMEN.md`/`state.json`): hallazgo #1
      (no consentimiento reforzado — **now closed**) and hallazgo #3 (desactivar ≠ eliminar —
      **now closed**, real supresión exists). Still open: hallazgo #2 (no age-minimum check at
      registration), portabilidad/export (**resolved 2026-10-15, web only**: Perfil → Datos y privacidad → "Descargar mis datos" (`profile/components/PersonalDataExportSection`, `profile/lib/personalData.ts`) builds in the browser, from the app's own endpoints, either **Excel** = the pre-filled import template (re-importable) + Perfil/Correos/Consentimientos/Sesiones/Llaves sheets (`buildTemplate`'s new `extraSheets`), or **JSON** = every record as the API returns it (`format: "fik-personal-data"`, `version` 1, plus the categories its ids point at); the financial fetch is shared with the template (`import/lib/loadExistingData.ts`: `loadExistingData`, `templateRefs`); no new endpoint; the published privacy policy §6 says so, `CURRENT_PRIVACY_POLICY_VERSION` = `2026-10-15`), and the seudonimización
      caveat above (moot for deletion since 2026-10-14: nothing is kept).
  - **session** (specs/023, "Sesiones y dispositivos reales", 2026-09-19): `Session`
    (table `session`) is a dominio-tabla propio sin `presentation/` (mismo trato que
    `passkey`/`mfa-recovery-code` — sus comandos/queries viven en `user`'s application
    layer, compuesto vía `session.data.module.ts`). Reemplaza el `EXAMPLE_SESSIONS`
    placeholder de `SecuritySection`: cada login exitoso (password, con/sin MFA, o
    passkey) **y cada registro de cuenta** crea una fila real, cuyo `id` (UUID v7) viaja
    como claim **`sid`** dentro de AMBOS tokens (access y refresh) de ese login —
    `TokenIssuer.issue(user, sessionId?)` lo reutiliza en cada refresh (la rotación de
    tokens ya existente conserva la MISMA sesión, nunca crea una nueva) o lo genera
    nuevo en un login. **`JwtAuthGuard` reemplazó su consulta `prisma.user.findUnique`
    por `prisma.session.findUnique({where:{id:sid}, include:{user:{select:{status}}}})`**
    — sigue siendo UNA sola consulta por request, ahora partiendo de la sesión: si la
    fila no existe (cerrada o purgada), rechaza igual que una cuenta `DISABLED` — esto
    es lo que logra que cerrar una sesión revoque su access token **de inmediato**
    (la siguiente request, no solo el próximo refresh), sin agregar una consulta nueva.
    Cerrar una sesión —individual (`DELETE /auth/sessions/:id`), "cerrar todas las
    demás" (`POST /auth/sessions/revoke-others`), o el propio `logout` (extendido para
    borrar la sesión saliente antes de limpiar cookies)— es un **DELETE real, sin
    historial** (decisión explícita del usuario en `/speckit-clarify`): la fila existe
    si y solo si la sesión sigue activa. Un cron diario nuevo (`SessionCleanupCron`,
    mismo patrón que `IdempotencyCleanupCron`, corrido una hora después para no competir)
    purga filas vencidas que nadie cerró a mano — defensa en profundidad, ya que
    `listActiveByUser` filtra `expiresAt > now` en la propia consulta de listar.
    `deviceLabel` (ej. "Chrome · Windows") se deriva del `User-Agent` **una sola vez**
    al crear la sesión vía **`ua-parser-js`** (dependencia nueva, solo `apps/api`) —
    nunca reparseado en cada lectura. `country` es **opcional e "inerte sin
    configurar"**, mismo patrón que S3 en adjuntos: lookup local (sin red) contra un
    archivo GeoLite2 vía **`maxmind`** (dependencia nueva), ruta configurable por
    **`GEOIP_DB_PATH`** — sin la variable o sin el archivo, las sesiones funcionan
    igual, solo sin país. `GET /auth/sessions` marca `isCurrent` comparando cada fila
    contra el `sid` del access token de esa request (nunca almacenado en la fila —
    es un atributo de la consulta, no de la sesión). **Limitación deliberada, fuera de
    alcance** (cambiar la contraseña o desactivar MFA revocando las demás sesiones se
    resolvió en specs/024, ver la Amendment más abajo): tampoco hay notificación de
    "nuevo dispositivo", límite de sesiones simultáneas, ni revocación automática por
    comportamiento sospechoso (`docs/PENDING.md` punto 4). Sin migración (`db push`;
    dev-only).
    Amendment (ciudad + nombre de país, 2026-09-19): `GeoIpLookup` pasó de leer una base
    GeoLite2-**Country** a una GeoLite2-**City** (`CityResponse` de `maxmind`, superset
    del shape anterior — un archivo Country-only sigue andando, solo que `city` queda
    siempre `null`). `Session` gana columna **`city`** (nullable, mismo trato "mejor
    esfuerzo, nunca bloqueante" que `country` — GeoIP a nivel ciudad es notablemente
    menos confiable que a nivel país, sobre todo en redes móviles/NAT de operador). El
    nombre completo del país ("Chile" en vez de "CL") se deriva **en el frontend** vía
    `Intl.DisplayNames` (`SecuritySection.tsx`'s `formatLocation`) — no se guarda ni se
    calcula en el backend, así que localiza gratis con el idioma del usuario sin ida y
    vuelta al servidor. `GeoIpLookup.lookupCountry(ip)` pasó a
    `GeoIpLookup.lookup(ip): Promise<{country, city}>`. También se corrigió un caso real
    encontrado al probar con IPs reales: algunas IPs (anycast, ej. `1.1.1.1`) no traen
    `country` en absoluto, solo `registered_country` (dónde está registrado el bloque de
    IPs) — el lookup ahora cae a ese campo en vez de devolver `null` de más.
    **Ayuda de desarrollo temporal**: en `localhost` el server solo ve IPs loopback
    (`127.0.0.1`/`::1`), que nunca resuelven — `GeoIpLookup` las reemplaza por una IP
    pública de prueba fija SOLO cuando `NODE_ENV !== "production"`, para poder ver el
    dato mientras se desarrolla contra `localhost`. Marcado explícitamente como
    removible (`DEV_FALLBACK_IP` en `geoip-lookup.ts`).
    Amendment (sesiones cerradas se conservan 3 días — reemplaza el DELETE inmediato,
    2026-09-19): decisión de producto explícita que **revierte** el diseño original
    ("real DELETE, sin historial"). `Session` gana **`closedAt`** (nullable,
    `null` = abierta); cerrar una sesión —individual, "cerrar todas las demás", logout,
    o vencimiento natural por tiempo una vez que el cron lo nota— **estampa `closedAt`
    en vez de borrar la fila**, que queda visible en `GET /auth/sessions` marcada como
    cerrada durante **`SESSION_CLOSED_RETENTION_DAYS`** (constante = 3, en
    `session.entity.ts`, no una env var) antes de que el mismo cron la borre de verdad.
    `JwtAuthGuard`/el refresh siguen revocando de inmediato — su chequeo pasó de
    "¿existe la fila?" a "¿`closedAt IS NULL` y `expiresAt` no venció?", así que cerrar
    sigue siendo instantáneo para el dispositivo afectado; lo único que cambió es que
    ya no desaparece del todo. El cron (`SessionCleanupCron`) pasó a **dos fases**:
    (1) `CloseExpiredSessionsCommand` — "detecta" cualquier sesión abierta cuyo
    `expiresAt` ya pasó y le estampa `closedAt` (así el vencimiento natural entra al
    mismo mecanismo que un cierre explícito); (2) `PurgeClosedSessionsCommand` — borra
    lo cerrado hace más de 3 días. Corren en ese orden en el mismo tick para que una
    sesión recién vencida no tenga que esperar al día siguiente para empezar a contar
    su retención. La consulta de listar (`listByUser`, ya no filtra por `expiresAt`)
    calcula el `closedAt` efectivo también para una sesión vencida-pero-no-barrida-
    todavía (`closedAt ?? (expiresAt <= now ? expiresAt : null)`), para que la UI nunca
    muestre como "activa" algo que ya no lo es solo porque el cron diario no pasó
    todavía. Los métodos del puerto se renombraron para reflejar esto:
    `deleteOwned`/`deleteAllExceptForUser`/`deleteExpired` → `closeOwned`/
    `closeAllExceptForUser`/`markExpiredAsClosed`+`purgeClosedBefore`; `logout` usa el
    nuevo `closeById` (sin chequeo de ownership — el `sid` ya viene de un refresh token
    verificado criptográficamente). Web: `SecuritySection` muestra una fila cerrada
    atenuada (`opacity-60`), con "Cerrada el {{date}}" en vez de país/última actividad,
    sin botón "Cerrar" propio; "Cerrar todas las demás" solo cuenta sesiones ABIERTAS
    para decidir si mostrarse. Contrato: `Session.closedAt: string | null` nuevo.
    Sin migración propia más allá de `db push` (dev-only).
    Amendment (revocar sesiones al cambiar contraseña o desactivar MFA — specs/024,
    2026-09-19): cierra la limitación documentada arriba. `SessionRepositoryPort` gana
    **`closeAllExceptForUserWithTx(tx, userId, exceptId)`** — no existía variante
    transaccional (el doc-comment del puerto afirmaba que este dominio nunca la
    necesitaría; quedó corregido); `closeAllExceptForUser` (la no-transaccional, que
    sigue usando `RevokeOtherSessionsHandler`) ahora delega en ella pasándole
    `this.prisma`, sin duplicar la query. `ChangePasswordCommand`/`DisableMfaCommand`
    ganan un tercer parámetro `currentSessionId` (el `sid` de quien hace el cambio,
    `AuthUser.sessionId` — mismo origen que ya usa `RevokeOtherSessionsCommand`, nunca
    del cuerpo del request). `ChangePasswordHandler` pasó de un `persist()` sin
    transacción a uno con `prisma.$transaction` propio (no tenía ninguno);
    `DisableMfaHandler` ya tenía uno (User + `MfaRecoveryCode`) y solo ganó la tercera
    llamada — en ambos casos, si el cierre de sesiones falla, **todo se revierte**
    (decisión de producto: atomicidad, no best-effort — cambiar la contraseña/MFA y
    dejar alguna sesión vieja viva por un error de infraestructura sería peor que
    fallar la operación completa). Web: `ChangePasswordDialog`/`DisableMfaModal`
    (`SecuritySection.tsx`) muestran un `FormNotice tone="warning"` (componente ya
    existente) advirtiendo ANTES de confirmar que la acción cerrará las demás sesiones
    — sin ningún aviso posterior (ni toast ni contador, decisión explícita de
    producto); ambas mutaciones invalidan la query `["sessions"]` en éxito, igual que
    ya hacían `closeSession`/`revokeOtherSessions`. Sigue pendiente, fuera de alcance:
    correo de aviso (no hay `EmailPort` en el proyecto), notificación de "nuevo
    dispositivo", límite de sesiones simultáneas, revocación por comportamiento
    sospechoso. Sin cambio de contrato HTTP ni de schema. Ver
    `specs/024-revoke-sessions-on-change/` para el detalle completo.

    Amendment (step-up antes de cerrar la sesión de otro dispositivo, 2026-09-25): cerrar
    **cualquier** sesión que no sea la propia — un botón "Cerrar" individual sobre otro
    dispositivo, o "Cerrar todas las demás" — ahora exige haber verificado la identidad
    recientemente, para que un token robado no pueda expulsar al dueño real de sus propios
    dispositivos con solo el access token en la mano. **Cerrar la sesión PROPIA (cerrar sesión)
    queda exenta** — eso ya lo decide quien la está usando. `Session` gana **`stepUpAt`**
    (nullable): se estampa al verificar con éxito y, si tiene menos de **5 minutos**, autoriza
    cualquier cierre de otra sesión sin volver a pedir verificación — una ventana de "libre
    cierre" corta a propósito, no una sesión de administrador de duración indefinida. Verificación
    por **TOTP, llave de acceso o contraseña** — `auth.stepUpMethodsFor({mfaEnabled,
passkeyCount})` decide cuáles ofrecer (TOTP y/o passkey si están configurados; contraseña
    siempre como respaldo, y la única opción si no hay ninguno de los otros dos, por decisión
    explícita del usuario en la clarificación de este feature). Tres endpoints nuevos bajo
    `AuthController`: `POST /auth/sessions/step-up` (código TOTP o contraseña),
    `POST /auth/sessions/step-up/passkey-options` + `.../passkey-verify` (la ceremonia de passkey
    en dos pasos, reutilizando el mismo mecanismo de cookie de desafío firmada que ya usa el login
    con llave de specs/022). El puerto **`SessionStepUpPort`** (`markSteppedUp`/`steppedUpAt`) es
    un segundo token sobre el MISMO `PrismaSessionRepository` — el precedente de
    `CreditStatementLookupPort` (un segundo puerto angosto sobre un adapter ya existente en vez de
    una consulta cruzada de dominio) aplicado aquí. `CloseSessionHandler`/
    `RevokeOtherSessionsHandler` llaman a un helper compartido nuevo,
    `user/application/step-up.ts`'s `assertRecentStepUp(stepUp, userId, sessionId)`, que lanza
    **`StepUpRequiredError`** (`STEP_UP_REQUIRED`, 403) — el primer uso de 403 en
    `DomainError.httpStatus` desde el rate-limit de MFA (2xx). La validación de TOTP se extrajo a
    `user/application/totp.ts` (`isValidTotp`, `MFA_LOCKOUT_THRESHOLD`/`MFA_LOCKOUT_MINUTES`) desde
    `verify-mfa-login.handler.ts`, que ahora la importa — mismo mecanismo de lockout (5 intentos,
    15 minutos), reutilizado en vez de duplicado, mismo candado de fila (`SELECT ... FOR UPDATE`)
    que ya usaba el login con MFA para la carrera de intentos concurrentes. Web:
    `StepUpPanel.tsx` (un `ConfirmModal`) decide qué campo mostrar según los métodos disponibles;
    `SecuritySection.tsx`'s `withStepUp(action)` envuelve tanto el "Cerrar" individual como "Cerrar
    todas las demás" — recuerda la última verificación exitosa en un ref (`verifiedUntilRef`) para
    no volver a pedirla dentro de la ventana de 5 minutos, aunque el servidor igual la revalida en
    cada llamada. **Sin migración propia** más allá de `db push` (dev-only) — la columna
    `stepUpAt` se agregó con el consentimiento explícito del usuario para esta acción de agente de
    IA potencialmente destructiva sobre la base de datos local (`PRISMA_USER_CONSENT_FOR_
DANGEROUS_AI_ACTION`), confirmado no ser producción.

    Amendment (sesiones cerradas colapsadas en un desplegable, 2026-09-25): la lista de
    "Sesiones y dispositivos" separaba sesiones abiertas y cerradas en dos bloques siempre
    visibles — con varias sesiones cerradas (que se conservan 3 días, ver la amendment de arriba)
    la lista se volvía larga sin que la mayoría de esas filas importara. `SecuritySection.tsx`
    ahora muestra solo las sesiones ABIERTAS en la lista principal y agrupa las cerradas dentro de
    un `<details>` colapsado por defecto (`profile.security.sessions.closedGroup`, con el conteo),
    reutilizando el mismo `SessionRow` para ambos grupos — una fila cerrada se atenúa
    (`opacity-60`) y muestra "Cerrada el {{date}}" en vez de un botón "Cerrar". Puramente de
    presentación: ningún endpoint ni comportamiento de retención cambia.

    Amendment (geolocalización vía IPinfo con caché, reemplaza MaxMind como fuente
    preferida — specs/026, 2026-09-19): `GeoIpLookup` (`user/application/geoip-lookup.ts`)
    gana un segundo camino, preferido sobre el archivo `.mmdb` local cuando está
    configurado: **IPinfo Lite** (`https://api.ipinfo.io/lite/{ip}`, gratis e ilimitada,
    solo país+ASN — sin ciudad —, licencia **CC BY-SA 4.0** que exige atribución visible).
    Nuevo dominio-tabla **`ip-geolocation-cache`** (mismo trato mínimo que
    `idempotency-record`: `domain/`+`infrastructure/` sin `presentation/`, más un
    `application/` acotado a un único comando de purga) — tabla **global** (sin `userId`,
    clave = IP exacta) que `GeoIpLookup` consulta ANTES de llamar a IPinfo y en la que
    escribe cada respuesta 2xx genuina, con TTL fijo de **60 días** (purgado por
    `IpGeolocationCachePurgeCron`, `EVERY_DAY_AT_5AM`, mismo patrón que
    `IdempotencyCleanupCron`/`SessionCleanupCron`, offset para no competir con ninguno de
    los dos). La interfaz pública `GeoIpLookup.lookup(ip): Promise<GeoLocation>` no cambia
    — `SessionIssuer` no se entera del swap interno. **Prioridad de fuente, nunca
    combinadas**: `IPINFO_TOKEN` configurado → IPinfo (+caché) es la ÚNICA fuente para esa
    llamada; sin él, cae a MaxMind si `GEOIP_DB_PATH` sigue configurado; sin ninguno, sin
    país. Un fallo de IPinfo (red, timeout, status no-2xx — un token inválido responde 403,
    verificado contra la API real) **nunca se cachea**, para que se autocorrija en el
    siguiente login en vez de dejar una IP "envenenada" sin país por los 60 días completos.
    `city` queda siempre `null` para toda sesión resuelta por este camino (Lite no lo
    entrega) — las sesiones ya guardadas con ciudad de MaxMind conservan su dato intacto,
    sin migración. Nueva atribución visible en `SecuritySection.tsx` (Perfil → Seguridad),
    un enlace a ipinfo.io bajo la lista de sesiones — cumple la condición de la licencia
    incluso con una futura sección de suscripción de pago en la app, ya que la
    geolocalización es una función de seguridad esencial, nunca parte de un plan pago. Sin
    cambio de contrato HTTP ni de dependencia nueva (`fetch` nativo de Node 20 — primera
    llamada de red saliente de este backend hacia un servicio de terceros que no es S3).
    Ver `specs/026-ipinfo-geolocation/` para el detalle completo.
    Amendment (MaxMind eliminado, 2026-10-10): IPinfo es la única fuente. La rama local de
    MaxMind de `GeoIpLookup`, `infra/config/geoip.config.ts`, la variable `GEOIP_DB_PATH`, la
    dependencia `maxmind` y la entrada `apps/api/geoip/` de `.gitignore` se eliminaron. Sin
    `IPINFO_TOKEN` las sesiones no tienen país. `Session.city` queda solo en las sesiones
    guardadas antes (IPinfo Lite no da ciudad). `test/setup-env.ts` borra `PASSKEY_RP_ID` del
    `.env` cargado, para que un rpId de producción en el `.env` local no rompa los tests.

  - **Second factor: methods, remembered devices, new recovery codes** (specs/040, 2026-11-05):
    `User.mfaMethod` (`TOTP`|`EMAIL`; null with `mfaEnabled` reads as TOTP, migration
    `20261105015638_mfa_options` backfills it) + `mfaPendingMethod`; `CurrentUser.mfaMethod`
    ("totp"|"email"). **Code by email**: table-domain `mfa-code` (`purpose` LOGIN/ENROLL/STEP_UP,
    `channel` EMAIL, `codeHash` = HMAC-SHA256 with `HKDF(MFA_ENCRYPTION_KEY, "fik/mfa-code")` over
    `"<id>:<code>"`, 10 min, partial unique index = one active code per purpose); `MfaCodeService`
    (`user/application/mfa-code-service.ts`) issues, sends through `MfaCodeSenderPort`
    (`EmailMfaCodeSender`, template `infra/email/templates/mfa-code.ts`, kind `mfa-code`) only to a
    CONFIRMED email, one per minute and 5 per hour (`MFA_CODE_RATE_LIMITED` 429 with
    `error.details.retryAfterSeconds`), and verifies by consuming atomically. Login with method EMAIL
    sends a LOGIN code and answers `{ mfaRequired, mfaMethod: "email", codeSent, retryAfterSeconds? }`
    (TOTP answers `mfaMethod: "totp"`); `POST /auth/login/mfa-resend` (pending cookie); verification,
    step-up (`POST /auth/sessions/step-up/email-code` + `{ method: "email", code }`) and the 5/15-min
    lockout share one counter; a recovery code never completes a step-up. `POST /auth/me/mfa/enroll`
    takes `{ method? }` (absent = totp) and ALWAYS needs a recent step-up of the caller's session (since 2026-11-09, GHSA-jhp2-jfjr-fqfq: the first factor becomes the step-up method, so a session holding only a cookie must not enrol one it controls); with MFA on it is a METHOD CHANGE
    (`MFA_SAME_METHOD` for the active one; `MFA_EMAIL_NOT_VERIFIED`); confirming a change keeps the
    recovery codes (`recoveryCodes: null`), drops the TOTP secret when moving to email, forgets the
    remembered devices and sends `MFA_METHOD_CHANGED`. **Remember this device**: `rememberDevice` on
    `login/mfa-verify` → table-domain `trusted-device` (SHA-256 of the token only, fixed 30 days, max 10) + httpOnly cookie `mfa_trusted` (`path=/api/v1/auth`); a valid one of THIS account skips the
    second factor, never the password; `GET/DELETE /auth/me/mfa/trusted-devices[/:id]`; forgotten on
    password change/reset, MFA off/changed and new recovery codes. **New recovery codes**: `POST
/auth/me/mfa/recovery-codes` spends the session's step-up (`SessionStepUpPort.consumeWithTx`).
    Notices `RECOVERY_CODES_REGENERATED`, `TRUSTED_DEVICE_ADDED`, `MFA_METHOD_CHANGED`. Maintenance
    gains two sweeps (expired devices, codes used/expired > 7 days). Web: `MfaEnrollmentPanel`
    (method choice; email needs a confirmed address and warns it is less safe; `mode="change"`),
    "Cambiar método", "Generar nuevos", `TrustedDevicesList`, `StepUpPanel` email option; landing
    `LoginForm` "Recordar este dispositivo" + "Reenviar código" countdown; "Descargar mis datos"
    includes remembered devices. Privacy policy `2026-11-05`.
  - **Passkey attestation against the FIDO catalog** (specs/041, 2026-11-05; policy: informative +
    block compromised): registration asks `attestationType: "direct"` and never requires it. Both `me/passkeys/register-options` and `register-verify` need a recent step-up of the caller's session (2026-11-09, GHSA-jhp2-jfjr-fqfq: a passkey signs in without password or MFA and counts as a step-up method); web `PasskeySection` reopens `StepUpPanel` on `STEP_UP_REQUIRED` (e2e: `support/mfa.ts`'s `stepUp`/`forgetStepUp`; regression `step-up-bootstrap.http.spec.ts`).
    Table-domain **`authenticator-model`** (global, no `userId`): the FIDO MDS3 catalog, one row per
    AAGUID (`description`, `statement` JSON, `compromisedStatus` = the latest report when it is
    `REVOKED`/`USER_VERIFICATION_BYPASS`/`ATTESTATION_KEY_COMPROMISE`/`USER_KEY_*_COMPROMISE`,
    `catalogNumber`/`catalogNextUpdate`); replaced as a whole only by a greater catalog number.
    `user/application/authenticator-catalog.ts` downloads `https://mds3.fidoalliance.org/`, verifies it
    with `verifyMDSBlob` (`@simplewebauthn/server/helpers`) and loads the table into the library's
    `MetadataService` (`mdsServers: []`, permissive; reloaded when the stored number changes).
    `passkey-attestation.ts`: a passkey is VERIFIED only with a `packed`/`tpm`/`android-key`
    attestation carrying a certificate, a non-zero AAGUID in the catalog and the library's check
    passing; an attestation the library rejects is retried rewritten as `none` (never fails the
    registration). `passkey` gains `aaguid`/`authenticatorName`/`verifiedAt`/`compromisedAt`/
    `compromisedReason`; contract `Passkey.status` (`unverified|verified|compromised`, optional for
    older APIs) + `authenticatorName` + `compromisedAt`; `auth.isPasskeyUsable`. A verified model the
    catalog declares compromised → `PASSKEY_AUTHENTICATOR_COMPROMISED` (409, even with an expired
    catalog). `POST /auth/me/passkeys/register-suggestion` (read-only) prefills the name with the model
    from the claimed AAGUID. **Review** (MaintenanceCron, after the catalog refresh;
    `ReviewCompromisedPasskeysCommand`): with a non-expired catalog, marks verified passkeys of
    compromised models (conditional, never unmarked), closes their sessions in the same transaction
    (`session.passkeyId`, written by passkey login) and sends `PASSKEY_COMPROMISED` notices only for
    what it marked. Login/step-up with a marked passkey → `PASSKEY_COMPROMISED` (403); step-up counts
    usable passkeys only (`countUsable`). `PASSKEY_ADDED` names the verified model. Web: name prefilled,
    "Verificada"/"Comprometida" badges + model in the passkey list, model and status in "Descargar mis
    datos". e2e use an in-memory catalog (`test/e2e/support/passkey-attestation.ts`) since other files
    replace the global table. Migration `20261105234508_passkey_attestation`. Privacy policy
    `2026-11-05`.
  - **Security run-2 fixes** (2026-11-10, `.security/run-2`, not yet published): **removing a
    passkey needs a recent step-up** (`RemovePasskeyHandler`, `SESSION_STEP_UP`; it was the way to
    lower the step-up to the password) and, in the same transaction, closes the OTHER open sessions
    opened with it (`closeByPasskeysWithTx(…, exceptSessionId)`; the caller's stays). **`PATCH
/auth/me` changing the RUT needs a recent step-up**, can't clear it (`IDENTIFIER_REQUIRED`, 400)
    and sends the `IDENTIFIER_CHANGED` notice; re-sending the same RUT in another format is no
    change. **Unlocked user writes save only their own columns** — `UserRepositoryPort.saveFields`
    (`UserWriteField`): profile, preferences, onboarding, release notes and starting an MFA setup no
    longer put back stale counters/lockouts/password (a full `save`/`saveWithTx` is only for a row
    locked with `findByIdForUpdateWithTx`). **Login** runs bcrypt BEFORE the locked transaction (on
    the hash read unlocked; a hash changed meanwhile = refused without counting; already locked at
    read = no bcrypt), and an expired lockout restarts the count (`recordLoginFailure`), so one
    wrong password per 15 min no longer keeps someone else's account locked. **`password/reset`**
    checks the link with `EmailTokenRepositoryPort.isUsable` before hashing. **Passkey login**
    re-reads its passkey after opening the session (marked meanwhile → session closed,
    `PASSKEY_COMPROMISED`), and the compromise review also sweeps sessions still open on passkeys
    marked earlier (`closeOnCompromisedPasskeysWithTx`). Web: `PasskeySection`'s delete reopens
    `StepUpPanel` on `STEP_UP_REQUIRED`. **Run-2 deferred areas 2–3 (2026-11-11):** re-entering
    the password from inside a session — step-up by password, `POST /auth/me/password`,
    `disable-mfa`, `delete-account` — goes through `user/application/password-check.ts`'s
    `verifyPasswordCounted`, which counts on LOGIN's counter and lockout (bcrypt before the
    locked transaction, outcome recorded under `findByIdForUpdateWithTx`, `LOGIN_LOCKED` 429 while
    locked, the right password included); before, a stolen session could guess the password
    without limit and pass the step-up. Change-password, disable-mfa and confirm-mfa-enrollment
    re-read the user row LOCKED inside their write transaction and apply the change there (no
    user write saves an unlocked copy any more); change-password refuses if the hash changed
    since it was checked, confirm-mfa if the pending setup changed (`MFA_NOT_PENDING`). e2e
    `password-guess-limit.http.spec.ts`. **Run-2 deferred areas 1, 4, 5 + per-IP limits
    (2026-11-11):** (a) **request limits** — `infra/http/rate-limit.ts`: `@UseGuards(RateLimitGuard)`
    - `@RateLimit(policy)`, fixed windows in process memory (one shared store), `429 RATE_LIMITED`
      with `details.retryAfterSeconds` + `Retry-After`; policies `authAttempt` (per IP, 30/10 min:
      login, mfa-verify, passkey-options/verify, password/reset, email/verify), `authEmail` (per IP,
      10/h: register, password/forgot, login/mfa-resend), `heavyWrite` (per USER, 20/10 min — after
      `JwtAuthGuard`: import/transactions, import/template[/preview], attachment upload); an IPv6
      client counts by its /64 and also by its /48 (10× the limit, counting only requests its /64 let through, so one noisy
      client never locks out its neighbours); a full store drops windows still
      under their limit first, never one holding a client back; ON only with `NODE_ENV=production`, **`RATE_LIMITS_ENABLED=true|false`**
      overrides (tests and local runs share one loopback IP), anything else fails at boot; i18n
      `errors.RATE_LIMITED`. (b) A recovery code is compared OUTSIDE the row lock (up to 10 bcrypt),
      only its claim runs inside. (c) The MFA counter restarts once its lock ran out
      (`recordMfaFailure`, as login's did in run-2) — a stolen session's step-up shares it and could
      otherwise keep the owner's second factor locked. (d) A **pending email change is cancelled** by
      changing or recovering the password (`pending-email-change.ts`'s `cancelPendingEmailChangeWithTx`:
      `UserEmailRepositoryPort.cancelPendingWithTx` moves it to history + VERIFY_EMAIL links revoked,
      same transaction) — its public link could otherwise still take the account after the owner
      reacted — and the current confirmed address gets a new **`EMAIL_CHANGE_REQUESTED`** notice when
      a change is requested (not on a reused resend). e2e `email-change-cancel.http.spec.ts`,
      `infra/rate-limit.http.spec.ts`. (e) Web/landing/deploy/CI review (2026-11-11): every API response
      carries `infra/http/security-headers.ts`'s headers (`nosniff`, `DENY`, `default-src 'none'` CSP, HSTS,
      `no-referrer`; `useSecurityHeaders` in `main.ts`); both sites' `_headers` add HSTS (1 year,
      `includeSubDomains`, no preload); `safeReturnPath` refuses control characters (a tab between two
      slashes becomes `//host`); the JSON islands/JSON-LD in `<script>` escape `<` everywhere
      (`GuideAiTools` used a one-backslash escape that was a no-op). Closed 2026-11-12: Authenticated
      Origin Pulls uses mifik.cl's OWN client certificate (zone-level AOP; `deploy/origin-pull-mifik.pem`,
      expires 2029-11-11, rotation in `docs/DEPLOY.md` §7.2) and Caddy trusts only it — no longer
      Cloudflare's shared CA, which let any Cloudflare account reach the origin. Full CSP: see (g). (f) Tokens and
      factors (2026-11-12, migration `20261111120000_token_rotation_totp_replay`, expand only): the two session
      JWTs carry `typ` (`access`/`refresh`; a wrong type is refused, a missing one still accepted for tokens
      issued before) and `TokenIssuer` refuses to boot with equal `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET`; a
      refresh token carries a `jti` its `Session` honours (`refreshJti`, with `previousRefreshJti` accepted for
      `REFRESH_REUSE_GRACE_SECONDS` = 30 — two tabs at once): `SessionRepositoryPort.rotateRefresh` is ONE
      conditional SQL update returning `ROTATED`/`REUSED`/`GONE`, and an old token coming back (`REUSED`)
      closes the session; a session never slides past `SESSION_MAX_AGE_DAYS` = 30 after it opened. A TOTP code
      is single-use: `totp.ts`'s `totpStepFor` + `User.useTotpStep` keep `User.mfaLastTotpStep` and refuse a
      step not newer than it (login, step-up, enrolment). e2e helper `totpCodeFor` is `async` and hands out a
      fresh step each call (forgetting the account's last step in the test DB once a window runs out). "Reemplazar
      todo" (`POST /import/template` with `mode: REPLACE`) needs a recent step-up (`ImportTemplateHandler.execute`,
      before the idempotency key is reserved); the web reopens `StepUpPanel`. (g) Infra (2026-11-12): every GitHub Action is pinned by SHA (GitHub's own
      too); base images by digest (`node:24-slim` in the API Dockerfile, Caddy **2.11.9** and Vector in
      `deploy/docker-compose.yml`) with Dependabot `docker`/`docker-compose` entries; `deploy.sh` refuses a tag
      that isn't 12 hex chars; `deploy.yml` runs the SSM document named by the optional repo variable
      **`AWS_DEPLOY_DOCUMENT`** (`deploy/aws/fik-deploy-document.json`, only `deploy.sh <tag>`), else
      `AWS-RunShellScript`; both sites' `_headers` send a baseline CSP (`object-src 'none'; base-uri
'self'; frame-ancestors 'none'; form-action 'self'`). Since 2026-11-12 that line is REPLACED at build by the full policy:
      `apps/{web,landing}/scripts/csp.mjs` (run by each `build` script, helper `packages/ui/csp.mjs`) hashes
      every inline script of `dist/` into `script-src` (no `'unsafe-inline'`/`'unsafe-eval'`) and adds the
      origins from the build's `VITE_*`/`PUBLIC_*` vars; the app calls `@finance/contracts/browser`'s
      `disableSchemaJit()` so Zod never probes `new Function`. A new third-party origin goes in those scripts. The bank-account and installment-plan
      aggregate saves match `userId` as well as `id`. So do the money writes other domains enlist by id (2026-11-12):
      `BankAccountRepositoryPort.incrementBalanceWithTx`/`incrementCreditUsedWithTx`/`adjustOpeningWithTx`
      and the transaction ports' `updateAmountWithTx`/`deleteWithTx`/`saveUpdateWithTx`/`removeWithTx`
      take `userId` right after `tx`; someone else's row throws (P2025) and rolls the caller back. (h) Run-1 hardening
      leftovers (2026-11-12): `JwtAuthGuard` also requires `session.userId === sub`, and refresh rotation
      (`SessionRepositoryPort.rotateRefresh(userId, id, …)`) matches the owner; `verify-mfa-login` refuses a
      disabled account or one whose MFA was turned off since the pending token, and passkey login refuses a
      disabled account; the passkey challenge cookie and the MFA pending token carry a `jti` and are
      single-use (`infra/auth/one-time-claims.ts`, in process memory like the rate limits; the MFA one is
      given back when the code is wrong); attachment route params are `rowId`. What is still open: `docs/PENDING.md` (Seguridad —
      pendiente tras la revisión de run-3).
  - **Security run-3 fixes** (2026-11-14, `.security/run-3`, not yet published): **change password
    and delete account need a recent step-up** when the account has a second factor or a usable
    passkey (`user/application/step-up.ts`'s `requireStepUpIfProtected`, checked BEFORE the password
    and spent in the write transaction; web reopens `StepUpPanel` on `STEP_UP_REQUIRED`). **The
    login lockout no longer lets a third party lock the owner out**: every completed sign-in
    (register, login, MFA verify, passkey) sets the httpOnly cookie **`login_device`** (path
    `/api/v1/auth`, 180 days; stateless `base64url(payload).HMAC`, key = HKDF of
    `JWT_REFRESH_SECRET`, info `fik/login-device` — `user/application/login-device.ts`; it carries
    an HMAC of the account's password hash, so changing or recovering the password voids every
    device token issued before; the handlers issue it, the controller only sets it); a login
    carrying a valid one of THAT account ignores the account-wide lock and counts only its own
    failures (in memory, `failure-counter.ts`'s `loginDeviceFailures`, 5 → 15 min), never on the
    account row. **Re-entering the password inside a session** (step-up, change password, disable
    MFA, delete account) no longer shares login's counter: `verifyPasswordCounted` uses its own
    per-user in-memory count (`sessionPasswordFailures`, same 5/15 min) and those four routes carry a
    new per-user request limit **`sessionPassword`** (10 / 10 min). **Bounded inputs**:
    `extraCurrencies` ≤ `EXTRA_CURRENCIES_MAX` (10), upper-cased 3-letter codes, deduped (the removal
    check runs once per distinct code); `PATCH /wallet/reorder` ids ≤ `WALLET_MAX_ITEMS`, each once;
    account `cards` ≤ `ACCOUNT_CARDS_MAX` (20), `limits`/`extraCreditLimits` ≤
    `ACCOUNT_CURRENCY_LINES_MAX` (10); the attachment upload takes ONE file part and no text fields
    (multer `files: 1, fields: 0, parts: 1`). **Attachments**: at most
    `ATTACHMENT_MAX_PER_TRANSACTION` (10) per movement, `ATTACHMENT_MAX_PER_USER` (1000) and
    `ATTACHMENT_MAX_BYTES_PER_USER` (500 MB) per person (`ATTACHMENT_QUOTA_EXCEEDED`, 409); a file
    whose row fails to save is deleted. New table-domain **`storage-deletion`** (39th; `domain/` +
    `infrastructure/` + one system command): a Postgres trigger on every delete of a
    `transaction-attachment` row — its own, or a cascade from its movement, account or user,
    "Reemplazar todo" included — queues the storage key (migration
    `20261114120000_storage_deletion`, which also adds the SQL function `fik_uuid_v7()`), and
    `MaintenanceCron` deletes the objects (`PurgeDeletedObjectsCommand`, 500 per run, retried up to
    10 times). **`GET /transactions` without `limit` answers at most `TRANSACTION_UNPAGED_MAX` (1000)
    rows plus a cursor**; the web's `transactionsApi.list()` follows the cursor to fetch everything;
    a custom-field filter naming more than 30,000 movements answers `CUSTOM_FIELD_FILTER_TOO_BROAD`
    (400) instead of 500. **CI**: wrangler is pinned with its whole tree in
    `.github/wrangler/package-lock.json` (`npm ci --ignore-scripts`, Dependabot entry), never `npx`;
    a manual Deploy / landing-rates run works only from `main` (the `production` environment's
    branch rule already allows only `main`).
    **Run-3 hardening (second pass, 2026-11-14):** (a) contributions to a savings goal are edited,
    removed and created with the goal row (and then the entry) locked FOR UPDATE inside the
    transaction (`savings-entry/application/lock-entry.ts`'s `lockEntryForChange`, port
    `findOneForUpdateWithTx`), like closing a goal: removing an entry while its goal was being
    closed "to an account" returned its money twice. (b) **Every write that moves money on an
    account checks its limits on the account row LOCKED inside its transaction**:
    `transaction/application/account-limits.ts`'s `assertAccountEffectsLocked` (accounts locked in id
    order through the light `BankAccountRepositoryPort.lockLimitsWithTx`, effects netted per
    account, `MovementPolicy.assertNetEffect`: prepaid floor, declared overdraft, declared ceiling,
    pool ≤ limit; a change in the safe direction is never refused) and
    `incrementBalanceCheckedWithTx` for single-account writes. Used by create/update movement,
    create/update transfer and "Transferir pendientes" (inside `writeTransferPairWithTx`; the
    repository gained `updateTransferPairWithTx`), paying a debt or an instalment, savings
    contributions and the goal withdrawal, and paying/prepaying/correcting a statement. Create and
    update movement also re-run `MovementPolicy.validate` inside the transaction when a card's own
    limit or credit in another currency is involved (those are sums of other movements). Deleting a
    movement and the template import are not checked this way (undoing must always work; the import
    replays its own timeline). (c) Paying
    a statement and syncing it write `creditUsed` as a relative increment, never a save of the
    account read before; sync recomputes its deltas from the statement read locked; correcting a
    payment refuses with **`STATEMENT_CHANGED`** (409) when the locked re-read finds another paid
    amount. (d) The API registers only the JSON body parser (`NestFactory.create(…, { bodyParser:
false })` + `useJsonBodyLimit`; no urlencoded), and `infra/http/origin-check.ts`'s
    `useOriginCheck` refuses a write (not GET/HEAD/OPTIONS) whose `Origin` is present and not in
    `CORS_ORIGIN` (**`ORIGIN_NOT_ALLOWED`**, 403) — `SameSite=Lax` doesn't stop a sibling subdomain;
    a request without `Origin` (curl, tests) passes. (e) `MaintenanceCron` also sweeps the bucket
    (`SweepOrphanObjectsCommand`: up to 20,000 objects a day, UUID keys older than 24 h with no
    attachment row are queued in `storage-deletion`), so files left before the trigger existed get
    deleted too; it needs `s3:ListBucket` on the bucket.
  - **Security run-4 fixes** (2026-11-15, `.security/run-4`, not yet published): **the template
    import caps the instalments its plans expand into** — `imports.TEMPLATE_IMPORT_MAX_INSTALMENTS`
    (20,000, summed over `plans[].installmentCount` by `templateInstalmentCount`, a refine on
    `templateImportRequestSchema`; web `import.template.tooManyInstalments`): 5,000 plans × 600
    instalments passed the row cap and stalled the API ~7 s / +1 GB in the planner. **Confirming a
    second-factor setup** (`POST /auth/me/mfa/confirm`) is bound to the session that started it,
    within `MFA_ENROLLMENT_TTL_MINUTES` (30): `User.mfaPendingSessionId`/`mfaPendingAt` (migration
    `20261115043505_mfa_pending_session`, expand only; a setup without them answers
    `MFA_NOT_PENDING`, "start it again"), wrong codes count on the in-memory
    `mfaEnrollmentFailures` (5 → `MFA_LOCKED` 15 min) and the route carries the per-user
    `mfaEnrollment` request limit (10 / 10 min). Hardening in the same pass: the 5 MB JSON limit
    applies only under `LARGE_BODY_PATHS` (`/import`, `/custom-fields`,
    `/transactions/transfers/cover`), every other route takes 256 KB (`infra/http/body-limit.ts`);
    `auth/refresh`, `auth/logout` and `auth/session` carry the per-IP `sessionCheck` limit (300 / 10
    min); `disable-mfa` checks the step-up before the password; login compares against a dummy
    bcrypt hash when the RUT is unknown or locked (no timing oracle); step-up codes (TOTP/email)
    count on their own in-memory `stepUpCodeFailures`, never login's MFA counter; re-entering the
    password in a session runs one check per account at a time (`per-key-queue.ts`'s `serially`);
    passkey challenges name their ceremony (`login`/`register`/`step-up`, a mismatch is
    `PASSKEY_CHALLENGE_INVALID`); `customFields` input maps take at most 20 keys
    (`customFieldValuesMap`); attachment quotas are re-counted and saved in one transaction under a
    per-user advisory lock (`AttachmentRepositoryPort.saveWithinQuota`); the storage purge filters
    exhausted rows in the query and the orphan sweep resumes after the last key it reached
    (`listPage`'s `startAfter`); the custom-field summary refuses past 30,000 ids
    (`CUSTOM_FIELD_FILTER_TOO_BROAD`); `updateRoleWithTx` matches the card's owner; moving a
    movement to another account drops a stale `creditStatementId`; `StatementGenerationCron` logs
    instead of throwing; migration `20261115050000_normalize_extra_currencies` brings stored
    `extraCurrencies` to ≤ 10 unique upper-case codes. Still open (owner/infra, `docs/PENDING.md`):
    `CLOUDFLARE_API_TOKEN`/`SENTRY_AUTH_TOKEN` are repository secrets (move them to the `production`
    environment), the Cloudflare upload shares its job with the build, the AWS deploy role has no
    `ref` condition, and `bcryptjs` runs on the event loop.
  - **support-message** (specs/042, 2026-11-20, "Ayuda y sugerencias"): what a person writes to the
    team from the app. Table-domain `support-message` (four layers): `type` (`SupportMessageType`:
    SUPPORT/ADVICE/CHANGE_REQUEST/BUG_REPORT/OTHER), `subject` (≤120), `body` (≤4000), `status`
    (`SupportMessageStatus`: RECEIVED/IN_REVIEW/ANSWERED — changed by the team in the database, no
    admin panel; `answeredAt` is set and cleared by the trigger `support_message_answered_at`),
    optional technical data (`section` = the route with ids as `:id`, regex
    `support.SUPPORT_SECTION_PATTERN` with no digits; `appVersion` `v1.N`; `browser` = the caller's
    session `deviceLabel`, added by the server; `errorKind` CRASH/SERVER/NOT_FOUND + `errorCode`),
    `teamNotifiedAt`/`notifyAttempts`. **No name, email, RUT or IP in the row.** Class is derived,
    never stored: `support.messageClass(type)` — BUG_REPORT/CHANGE_REQUEST/ADVICE = **PRODUCT**,
    SUPPORT/OTHER = **HELP**. Endpoints `GET/POST /support/messages`, `DELETE /support/messages/:id`:
    POST is form (c) (`Idempotency-Key`, op `supportMessage.create`, 201) and refuses past
    `SUPPORT_DAILY_LIMIT` = 5 in 24 h with `SUPPORT_MESSAGE_LIMIT_REACHED` (429,
    `details.retryAt`) — counted over that operation's idempotency reservations INSIDE the effect's
    transaction (`IdempotencyRecordRepositoryPort.recentForOperationWithTx`), so a retry counts once,
    a refused attempt is released, and deleting a message returns no quota (this relies on
    `IDEMPOTENCY_RETENTION_HOURS` ≥ 24, pinned by a test). DELETE: HELP → deleted, PRODUCT →
    `userId = null`; a repeat answers `SUPPORT_MESSAGE_NOT_FOUND` (form (a)). Deleting the account
    deletes HELP messages in its transaction (`deleteHelpForUserWithTx`) and the FK's `SetNull`
    leaves PRODUCT ones anonymous — the ONE exception to "deleting the account deletes everything"
    (constitution 2.13.0, privacy policy 2026-11-20). The team is emailed AFTER the commit
    (`SupportMessageCreatedEvent` → `NotifyTeamListener` → `SupportTeamNotifier`): template
    `infra/email/templates/support-message.ts` (always Spanish), kind `support-message`, to
    `EmailConfig.supportInbox`, `replyTo` = the person's CONFIRMED email only (`OutgoingEmail.replyTo`,
    the Resend sender prefers it); a failure counts `notifyAttempts` and `MaintenanceCron` retries
    up to 5 (none outside production). Other tables only through narrow ports: `SessionDevicePort`
    (`SESSION_DEVICE`, 4th token on `PrismaSessionRepository`) and `UserContactPort` (`USER_CONTACT`,
    on `PrismaUserRepository`, exported by the new leaf `user.data.module.ts`). Migration
    `20261119120000_support_messages`. Web: `/support` (`domains/support`, two panes from
    `SUPPORT_PANES_MIN_WIDTH` 760 of the page: "Mis mensajes" beside the form or a message's detail),
    reached from the sidebar ("Ayuda y sugerencias", above Novedades; rail; phone "Más"), from Perfil
    (`PROFILE_LINKS` row in App) and from errors: `ErrorState` of kind server/notFound and the crash
    screen of `RouteErrorBoundary` (only with a session, `useOptionalUser`) link to
    `/support?nuevo=1&tipo=BUG_REPORT&origen=…&codigo=…&seccion=…` (`shared/lib/supportReport.ts`,
    read once and dropped by `prefillFromParams`); toasts and connection errors don't. The section of a
    message written from the sidebar is the last route the shell showed (`lib/lastSection.ts`). The
    form shows the technical data (removable) — "¿Dónde ocurrió?" is picked from a TREE of the
    app's screens and their parts (`lib/appAreas.ts`'s `APP_AREAS`, `AreaPicker`; stored in `section`
    as the key path, e.g. `/accounts/detail/billing/pay`; starts at the screen they came from via
    `areaForSection`; labels `support.areas.*`) — a PRODUCT notice, the screenshot slot "Próximamente"
    (ClickUp "Soporte: adjuntar captura de pantalla") and keeps the text on any failure. "Descargar mis
    datos" adds `supportMessages` / sheet "Mensajes de soporte". i18n `support.*`, `nav.support`,
    `errors.SUPPORT_MESSAGE_*`, `profile.export.*`.
  - **Account and security emails** (specs/032, 2026-10-11): two minimal table-domains composed by
    `user` (no `presentation/`) plus a cross-cutting module. **`user-email`** = the account's
    address registry: one `PRIMARY` (partial unique index), at most one `PENDING` (a requested
    change), and `PAST` history; any non-primary row can be deleted (`DELETE /auth/me/emails/:id`,
    `EMAIL_PRIMARY_NOT_DELETABLE`/`EMAIL_NOT_FOUND`). `User.email` and `User.emailVerified` are
    MIRRORS of the primary, saved by the user adapter in the same transaction. **`email-token`** =
    a link (32 random bytes base64url) stored only as its SHA-256; `VERIFY_EMAIL` lasts 48 h,
    `RESET_PASSWORD` 30 min; consumed once by a conditional `updateMany` (form (a)); a partial unique
    index keeps one active link per account and purpose (form (b)); issuing reuses a link sent < 60 s
    ago and allows 5 per hour (`EMAIL_RATE_LIMITED`). **`apps/api/src/infra/email/`** (global
    `EmailModule`): `EMAIL_SENDER` port, adapter chosen once at boot — **Resend** (native `fetch`,
    `Idempotency-Key` = the email's id) only when `NODE_ENV=production` AND `RESEND_API_KEY`;
    **disabled** anywhere else (nothing is sent; link endpoints answer `503 EMAIL_UNAVAILABLE`) —
    to try a real send locally, flip the `production` check in `email.config.ts` by hand (no
    local file capture, by decision 2026-10-11); `InMemoryEmailSender` for tests (`test/e2e/support/email-outbox.ts`). Templates
    are code (`templates/{layout,verify-email,reset-password,security-notice}.ts`, es/en in
    `infra/email/i18n`, HTML + text, every value escaped, no financial data); the logo is an INLINE image (`cid:fik-logo`) the Resend sender attaches to
    every email, from `templates/logo.generated.ts` (base64, written by `apps/landing/scripts/og.mjs`)
    — never a link to the site, which a mail client may not load. `user/application/account-emails.ts`'s
    `AccountEmailService` is the ONE place that issues links and sends; it never throws. Endpoints:
    `POST /auth/email/verify` (public), `POST /auth/email/verification` (resend, 202),
    `GET/POST /auth/me/emails` (request a change = add a PENDING row + send its link; the address
    only changes when that link is opened, and the old confirmed address is told; **changing or
    deleting an address needs a recent step-up** of the caller's session — the same 5-minute one
    closing another session uses: TOTP or a passkey when the account has one, the password only
    when it has neither — checked BEFORE anything else, so a stolen session can't change the email
    and then recover the password, nor learn which addresses are taken; web: `useStepUp` reopens
    `StepUpPanel` on `STEP_UP_REQUIRED` and retries; verifying a link reads the address and writes
    inside one transaction, the account row locked, with conditional updates, and replacing a
    pending address voids its links), `POST
/auth/password/forgot` (public, **always 202 `{}`**, the lookup by RUT happens after answering;
    only a confirmed address of an ACTIVE account gets a link), `POST /auth/password/reset` (public;
    one transaction: consume, new hash, `User.resetPassword` clears the login lockout, closes EVERY
    session — `closeAllForUserWithTx` —, and since 2026-11-12 deletes every passkey (one added from a
    stolen session would otherwise survive the recovery; the notice and the page say so), never signs
    in, MFA still required). **`PATCH /auth/me` no
    longer takes `email`** (`.strict()`, 400). Registration creates the PRIMARY row and sends the
    verification. **Security notices** (`AccountSecurityEvent` → `SendSecurityNoticeListener`,
    background, logged on failure, only to a CONFIRMED address, in the account's language):
    password changed/reset, MFA on/off, passkey added/removed (named), email changed (to the OLD
    address) and account deleted (captured before deleting). `CurrentUser` gains `emailVerified`.
    `MaintenanceCron` gained a 4th step (`PurgeStaleEmailTokensCommand`, used/expired > 7 days).
    Web: an unconfirmed email is NOT a banner on every page (2026-10-11): an amber dot on the avatar (sidebar, rail, the phone's "Más" tab and its Perfil item, `AttentionDot` in `AppLayout`), and in Perfil `contactCompleteness` counts it as pending (`unconfirmed`, "Confirma tu correo") while `profile/components/EmailVerificationBanner` (resend with its outcome in words) sits on top of Información personal,
    Información personal's email row asks for a change (shows "Cambio pendiente a …"),
    `EmailHistorySection` (registry, delete, resend). Landing: `/{es,en}/verify-email/` and
    `/{es,en}/reset-password/` (noindex, no canonical, out of the sitemap — `PageLayout`'s
    `utility` prop; plain scripts in `domains/auth/scripts/`, no React). The token rides in the address, so those pages
    drop it from the bar once read (`forgetTokenInAddress`, `history.replaceState`; a reload then shows
    "enlace inválido"), declare `<meta name="referrer" content="no-referrer">`, and
    `public/_headers` serves them `Cache-Control: no-store` + `Referrer-Policy: no-referrer`, and "¿Olvidaste tu
    contraseña?" in `LoginForm` now sends the typed RUT. Seed: the demo user's address is
    confirmed. Out of scope (see `docs/PENDING.md`): new-device notices, financial notifications,
    mute preferences.
- **Errors:** the API returns **language-agnostic codes** `{ error: { code, field? } }` (never localized prose); the frontend maps `code` → `errors.<CODE>` in es/en. `AllExceptionsFilter` (`infra/http`) preserves the specific `code`/`field` thrown on the exception (e.g. `EMAIL_TAKEN`, `CARD_REQUIRED`) and only falls back to a generic status-derived code (`UNAUTHORIZED`, `CONFLICT`, …) when the exception carried none — a prior version of this filter discarded every domain-specific code and must not regress.

## Conventions

- **Money:** never floats. Cross the boundary as **decimal strings** (zod `moneyString` in contracts); compute with `@finance/money` (`decimal.js`) / `Prisma.Decimal` at schema precision. **Instalments are whole units of their currency** (2026-09-27): `equalPrincipalSchedule({ …, currency })` rounds each instalment (and its interest) to `currencyScale(currency)` — CLP 0, USD 2, CLF 4 — and the last one absorbs the remainder (64.990 CLP in 3 = 21.663 + 21.663 + 21.664). Used by `InstallmentPlan` (create/regenerate), `Debt.nextInstallmentAmount`/`pendingAmount` (an even split charges row by row), and the web mirrors (`schedulePreview`, `debtSchedule`'s `debtInstallmentAmounts`, `calcRemaining`) — never divide a principal by hand. Already-stored schedules keep their old amounts (no migration).
- **The product name in text is italic** (2026-10-11): wherever "mifik" is written as a word (not the logo) and the place can format it, it goes in italics — `withBrand(text)` (React) / `brandHtml(text)` (Astro `set:html`) from `packages/ui/src/shared/lib/brand.tsx`, `bodyHtml` for the email HTML body (`infra/email/templates/escape.ts`). Catalog strings keep the plain word, because they also feed places with no formatting: tab titles, meta/OG, alt text, email subjects and plain-text versions, spreadsheet cells, the TOTP issuer and the passkey `rp.name`. The word alone: the domain (`mifik.cl`), an address or a URL is untouched (`(?<![\w@./-])mifik(?![\w-]|\.\w)`). A sentence rendered through `<Trans>` may carry `<brand>mifik</brand>` itself (`auth.sensitiveDataConsent`). Tests that look a sentence up by its text use the element's joined `textContent`.
- **Validation:** request bodies/queries validated with **zod** schemas from `@finance/contracts` via `ZodValidationPipe` (NOT Nest's class-validator).
- **Identifiers (specs/016):** every row's `id`, across all 29 tables, is **UUID v7** — `schema.prisma`'s `@default(uuid(7))` (Prisma 7 generates it client-side, no native Postgres v7 function needed); the handful of write paths that mint an id explicitly (a cross-referenced value needed before insert, or a non-PK correlation value like `transferGroupId`) go through the one shared helper `apps/api/src/infra/id/generate-row-id.ts`, never a bare `randomUUID()`. Validated at the boundary via the shared zod schema `rowId` (`packages/contracts/src/common/row-id.ts`, `z.uuidv7()`) — every path param and every id-shaped body field uses it, never a bare `z.string()`; a malformed id, or a well-formed UUID of the wrong version, is rejected `400 INVALID_ID_FORMAT` before any query runs (`ZodValidationPipe`/`ZodParamsPipe`). Business identifiers (institution `code`, CBU, `RUT-`/`PSP-`/`AGF-` catalogue keys) are untouched by this — separate columns, their own validation, never the row's PK. **The keyset pagination cursor and the attachment storage key are NOT row identifiers and are deliberately opaque in a different way (specs/017):** `transaction/application/queries/transaction-cursor.ts`'s `encodeCursor`/`decodeCursor` sign the cursor — `base64url("<version>|<occurredAt>|<id>") + "." + base64url(HMAC-SHA256(secret, payload))`, secret from the required env var **`CURSOR_SIGNING_SECRET`** (`infra/config/cursor.config.ts`'s `getCursorSigningSecret`, `ConfigService.getOrThrow`, fails fast at boot like the JWT secrets) — any tampered/unversioned/malformed cursor throws `InvalidCursorError` (`INVALID_CURSOR`). `transaction-attachment/domain/attachment-policy.ts`'s `storageKeyFor()` returns a flat `randomUUID()` (v4, not the row's own v7 id — v7 embeds a timestamp that would leak upload time) with no relation to `userId`/`transactionId`/`attachmentId`/filename, since that key egresses verbatim inside the presigned URL handed to the browser.
- **Per-user isolation:** every repository query is scoped by `userId`; controllers use `@CurrentUser`.
- **i18n:** every UI string in BOTH `es.json` and `en.json` of its catalog (identical keys, a parity test each): shared strings in `packages/i18n/src/`, the public site's `landing.*` in `apps/landing/src/i18n/`; the API never returns localized text.
- **Styling / design system:** Tailwind utility classes + `src/shared/ui` primitives (button, input, label, field, card, badge, table, page-header, states, theme-toggle, overlay (Modal/Window/ResponsiveSurface/FormSurface/ConfirmModal), tabs, segmented, sparkline). **Tokens are the only source** of color/size (CSS variables in `src/styles/index.css`); never hardcode `#hex`/`rgb()` — use token classes (`bg-background`, `text-muted-foreground`, `text-brand`, `bg-accent`, …). Palette includes the **clay `--accent`** channel (`#F4A261` dark / `#E76F51` light). Theming via `data-theme` on `<html>` (**dark default**, light, system) through `src/theme/ThemeProvider`; icons from **Lucide**, font **Geist** (`@fontsource-variable/geist`, Inter fallback). Full guide: `docs/{english,spanish}/DESIGN_SYSTEM.md`.
  **Breakpoints (stipulated):** Tailwind's DEFAULT scale, with an agreed meaning per step — no custom
  screens: base (no prefix) = **phone**, `sm` 640 = end of phone / start of **tablet**, `md` 768 =
  **tablet**, `lg` 1024 = **tablet**, `xl` 1280 = **widest tablet** (last stop before desktop), `2xl`
  1536 = **desktop** (second columns, per-column scrolling). The
  table lives in **`apps/web/breakpoints.ts`**, which is also the single source the JS media queries read
  (`minWidth(name)` → `DESKTOP_QUERY` = `2xl` in `shared/lib/useMediaQuery.ts`, `SHEET_QUERY` = `sm` in
  `shared/ui/overlay/surface.tsx`). **Never hardcode an arbitrary `min-[NNNpx]:` class or a
  `(min-width: NNNpx)` string, and don't add custom screens** — when a layout's CSS switches at one width
  and its JS at another, the gap is a state nobody designed (this shipped twice: a 1150 query against a
  1540 class hid a desktop aside AND its mobile tab, making cards unreachable; a 420 query against 450
  classes). Consequences of the stipulation: overlays are full-screen `Window`s below `sm` and
  `Modal`/`Drawer` from `sm` up; the account detail's two-column layout (cards aside) starts at `2xl`, so 1280-1535 is still the tablet form (single column + "Tarjetas" tab + card drawer). A within-component split (e.g. `AccountForm`'s section label column at `xl`) is not a stage decision and may still use `xl`.
  **Sidebar (reworked 2026-10-06):** three forms by viewport, all in `app/AppLayout.tsx`. Phone (below
  `sm`): no sidebar and no hamburger — a fixed bottom tab bar (Panel, Cuentas, "+", Movimientos,
  Más) with a "Más" bottom sheet for the rest, Perfil and Cerrar sesión; `main` pads for it. Tablet
  (`sm` to `lg`): the sidebar is always the icon rail (72px). From `lg`: the open sidebar (240px),
  which the user can contract to the rail (`localStorage` `finance.sidebarCollapsed`) from a button
  beside the brand; switching is instant (no width animation — a frequent gesture would slide the
  whole page). Sections are grouped (Panel; Tu dinero: Cuentas/Movimientos/Importar; Compromisos:
  Cuotas/Deudas/Recurrentes; Metas: Ahorros; Indicadores: Tipos de cambio — reference data, not the
  user's own money; Configuración: Columnas propias — keys `nav.groups.*`); Inversiones is no longer listed.
  The active section is a soft `bg-primary/10` fill with a 3px edge mark, not a solid block. The rail
  labels its icons with its own `RailTip` (hover AND keyboard focus; the rail doesn't scroll so the
  labels can stick out). "Nuevo movimiento" is in every form (button / rail "+" / tab "+") and its
  `TransactionCreateModal` lives in the layout. Cerrar sesión is still beside the profile. **Amendment (navigation redesign "Fijados + Ctrl K + Nuevo", 2026-11-21, design 6 of the nav canvas):** the open sidebar shows "Fijados" (Panel + up to `MAX_PINNED` = 5, default Cuentas/Movimientos/Cuotas; star to pin/unpin, `localStorage` `finance.nav.pinned`), then collapsible groups WITHOUT the pinned sections (an empty group hides; untouched, only the group holding the current section is open, choices in `finance.nav.groups`; a closed group with something due shows a warm dot). Importar and Plantillas are ALSO sidebar items (group Configuración, pinnable; restored 2026-12-12 after they had been left out) and remain actions of **"Nuevo"** (`app/nav/NewMenu.tsx`: Movimiento N, Traspaso T [`TransactionCreateModal`'s `initialMode` now also takes `"TRANSFER"`], Pagar facturación P [the next due statement, else `/accounts`], Importar cartola I, Desde plantilla L), shared with the phone's "+" sheet and the palette (`app/nav/useNavActions.ts`). **Ctrl K / ⌘K** (also the sidebar's "Buscar o ir a…", the rail's and the phone header's search button) opens `app/nav/CommandPalette.tsx`: empty it lists "Para hoy" (urgent items), actions and every destination; typed, it filters actions, destinations and guides (`/help/<id>`), accent-insensitive, with section keywords (`NavItem.keywords`). Badges come from `app/nav/useNavAttention.ts` = the Panel's `attentionItems` over the same queries (uncapped), counted per section. Footer: Novedades / Cómo usar / Ayuda as one row of icons, then the account. Phone "Más": search, the most urgent item, tiles in 3 groups with badges, a footer row (Novedades, Guía, Ayuda, Perfil, Salir). Sections live in `app/nav/navItems.ts`; `NAV_DESTINATIONS` = every palette destination. i18n `nav.{new,search,pinned,pin,unpin,attentionCount,actions.*,palette.*}`, `nav.groups.goalsAndIndicators`.
  **Container-width layouts:** when a sibling can change the space available
  (the collapsible sidebar), the decision belongs to the element's OWN width, not the viewport —
  `shared/lib/useElementWidth.ts` (ResizeObserver) does that, and two consumers use it:
  `TransactionTable` picks its full column-per-field table vs. its compact list at
  `TABLE_ROW_MIN_WIDTH` (760px of table, not of screen) — at a 1024px viewport that's the full table
  with the sidebar collapsed (~896px) and the compact one with it expanded (~736px); and
  `AccountDetailRoute`/`AccountEditRoute` decide the whole two-column layout (cards aside + per-column
  scrolling vs. single column + "Tarjetas" tab + card drawer) at `ASIDE_MIN_WIDTH` (1100px of view) —
  at 1280px the aside fits with the sidebar collapsed (~1152px) and doesn't with it expanded (~992px).
  Both fall back to the narrow layout until measured (safe at any width), and the route's former `2xl:`
  layout classes are now conditional (`cn(isDesktop && …)`, threaded into the sections as
  `columnScroll`) so CSS and JS can't disagree. `DESKTOP_QUERY` remains only for genuinely
  viewport-driven cases.
  Two-pane screens (Cuentas, Importar, Perfil, Soporte, Ayuda) each keep their own `*_PANES_MIN_WIDTH` constant in that file.
  Tailwind also sets `future.hoverOnlyWhenSupported` so every `hover:` compiles inside
  `@media (hover: hover)` — without it a tap on a touch device leaves the hover state stuck on.
  Amendment (brand mark "Cordillera", 2026-09-24 — design 2A): `shared/ui/brand-mark.tsx`
  (`BrandMark`, `variant: "compact" | "full"`) replaces the Lucide `Receipt` icon and the landing's
  "FA" tile in the sidebar, mobile header/drawer, landing header and `AppSplash`. Every color comes
  from new `--logo-*` tokens (both theme blocks): dark = outlined receipt on #10262a with a
  #6fb3b8 edge/total, light = white body with a #0e3b40 edge. `compact` (outline + snow + total,
  heavier stroke) is for nav sizes; `full` (printed rows, arrastre arrow) for ~48px and up.
  `apps/web/public/favicon.svg` is the static compact cut (line-only, no fill; switches to deep
  teal under `prefers-color-scheme: light`). **Product name is "mifik"** (lowercase, everywhere — renamed from "fik" on 2026-11-07 to match the domain, since "fik" alone collided with other brands in search; "fik" had replaced "Cuadra" 2026-10-10, which had replaced "FinanceApp"; domain `mifik.cl` / `app.mifik.cl`. The import template's hidden marker sheet stays `_fik` (never shown, so older templates still import) and its id column is now "ID mifik", with "ID fik" still read (`LEGACY_EXISTING_ID_HEADERS`). Internal identifiers keep "fik" on purpose: infrastructure names (`fik-app`, `fik-landing`, `/fik/prod/`, `fik-api`, ECR), the email logo `cid:fik-logo`, the MFA code HKDF info `fik/mfa-code` (changing it would invalidate live codes), the export format `fik-personal-data`, `virtual:fik-release-versions`, and code comments),
  slogan **"La columna de tus finanzas"** (`brand.name`/`brand.slogan` in es/en; shown in the
  landing header/footer and `AppSplash`). The TOTP issuer (`start-mfa-enrollment.handler.ts`) and
  the WebAuthn `rp.name` (`start-passkey-registration.handler.ts`) say "fik" too — an MFA entry
  enrolled before a rename keeps its old label ("FinanceApp" or "Cuadra") in the authenticator app. Package
  names (`@finance/*`) and the repo folder were deliberately left as they are.
  Amendment (brand mark "Cuaderno" + handwritten wordmark, 2026-10-10 — supersedes the receipt
  above; chosen from the "fik en los Andes" artifact, option 3). Two components in
  `packages/ui/src/shared/ui/`: **`BrandLogo`** (the full logo, wherever the name shows — sidebar,
  mobile header, landing header, `AppSplash`): the Andes as seen from Santiago (Aconcagua the
  highest peak) sketched in pencil with snow hatching (an `feTurbulence` displacement makes it
  read hand-drawn) ABOVE "fik" written in **Caveat Brush** (SVG `<text>`, so it is sized by height
  only; the range's coordinates are measured against the font's ink at 112px); and
  **`BrandMark`** (icon only — the collapsed rail, the crash screen, the favicon): a rounded tile
  with the same range over a ground line; `full` adds hatching. Tokens `--logo-tile`/
  `--logo-ridge`/`--logo-ground` (tile) and `--logo-sketch` (the logo's range on the page ground),
  both theme blocks. New dependency `@fontsource/caveat-brush` (latin subset, imported by
  `apps/web/src/main.tsx` and `PageLayout.astro`) — used only by the logo, never running text.
  **The slogan no longer sits next to the name.** It is now **"La columna que hace cuadrar tus
  finanzas"** / "The backbone that keeps your finances balanced" (`brand.slogan`) and appears in the landing footer
  (above `landing.footer.tagline`), a "Lo que buscamos" note (`landing.about.name.*`) inside Nosotros' "Cómo la construimos" card, the start of the home meta description, the OG image and its alt
  text. The home tab title was the brand alone ("fik"); since 2026-10-25 it is **"mifik · Finanzas personales en Chile"** / "mifik · Personal finance in Chile" (the brand alone collides with other brands in search). The country is never written into the string: `landing.meta.home.{title,description}` carry `{{country}}`, filled by `apps/landing/src/lib/market.ts` (`SITE_MARKET = "CL"`, `landing.market.<code>`, `metaTitle`/`metaDescription`, used by `PageLayout` and `/llms.txt`), so another market is that constant plus a catalog entry. Other pages keep the " · mifik" suffix; the WebSite/Organization JSON-LD lists `alternateName` "fik", "mifik finanzas", "mifik finance" (`BRAND_NAMES` in `lib/organization.ts`). Since 2026-11-07 the logo reads "mifik" (the range widened to the word: `X0 -1`, `X1 209`, `HEIGHT 62`, viewBox `-5 -152 218 158`), the OG images are `public/og/mifik-{es,en}.png` and the email logo shows at 160px. Both favicons (`apps/{web,landing}/public/favicon.svg`) are the compact tile.
  `scripts/og.mjs` draws the same logo, reading `scripts/fonts/CaveatBrush-Regular.ttf` (OFL,
  committed with its `OFL.txt`) since resvg can't use the woff2 files.
  Amendment (per-route tab titles, a real 404 page, a crash boundary, and a scrollbar-gutter
  fix, 2026-09-25): the router gained a pathless root, **`app/DocumentTitle.tsx`**, that keeps
  `document.title` in step with the deepest matched route's `handle` (`app/tabTitle.ts`'s
  `tabTitle(brand, section)` → "fik · Precios", or the brand alone with no section) — every
  route in `router.tsx` now carries a `handle: { title }` (an i18n key) next to its `path`, and `/`
  additionally carries `handle: { signedInTitle: "nav.dashboard" }` since it's the landing for a
  visitor and the Panel for a signed-in user (see `HomeRoute`) with two different tab titles for
  the same URL. **`app/NotFoundRoute.tsx`** replaces the blank screen any unmatched URL used to
  fall through to — same chrome split as `/`: `LandingLayout` for a visitor, `AppLayout` for a
  signed-in user, so a dead link doesn't also drop the navigation — with the attempted path shown,
  a link back and a Back button when there's app history to return to. **`app/
RouteErrorBoundary.tsx`** is the router's `errorElement` (was react-router's own default
  "Unexpected Application Error!" page): a thrown 404 route-error response renders
  `NotFoundRoute`, anything else renders a minimal crash screen with NO app/landing chrome at all
  (the layout itself may be what broke) — just the brand mark, a reload button and a plain `<a
href="/">` (a full navigation, not the router, since its state can't be trusted after a crash).
  New `app.notFound.*`/`app.crash.*` i18n keys. Unrelated small fix bundled in the same pass:
  the header/nav no longer shifts horizontally when navigating from a page that scrolls to one
  that doesn't — `html { scrollbar-gutter: stable }` reserves the scrollbar's width on every page,
  and while an overlay locks scroll `html:has(> body[data-scroll-locked])` drops the gutter
  (`scrollbar-gutter: auto`) so Radix's own compensation on `<body>` (exactly the gutter's width)
  takes its place: the content doesn't move, and the scrim/side panel reach the right edge instead
  of leaving an uncovered 15px strip (2026-10-06; the earlier `padding-right: 0 !important`
  override is gone). Amendment (2026-10-07): **the signed-in app has no page gutter** — its shell
  (`AppLayout`'s root, marked `app-shell`) is one viewport tall and only `<main>` scrolls, so a
  reserved gutter was an empty strip, and releasing it on lock widened the layout: every modal
  nudged the centred content ~7px right. `html:has(.app-shell) { scrollbar-gutter: auto }`. The
  landing pages keep the gutter; on lock `<body>` takes `--scrollbar-gap` as `margin-right`
  (`html:not(:has(.app-shell)) body[data-scroll-locked]`, outranking Radix's injected rule),
  measured on a scrolling probe by `shared/lib/scrollbarGap.ts` (`trackScrollbarGap`, from
  `main.tsx`).
  Amendment (one row format for every table, 2026-08-24): Movimientos, Cuotas and Facturación each
  had their own table conventions — different leading-icon shapes (circle vs. rounded-square vs.
  none), a shaded header only on Movimientos, three different table↔list breakpoints (860/860/640px
  of container), and instalment/billing amounts in plain foreground instead of the red/green a real
  outflow/inflow gets everywhere else. Unified: every such table's leading icon is a **circle**
  (`rounded-full`), tinted only where a real sign exists (Movimientos, by income/expense/transfer) —
  Cuotas and Facturación stay neutral `bg-chip`, since their icon names a category/period, not a
  flow; every header gets `bg-muted/50`; the table↔list breakpoint is the single
  **`TABLE_ROW_MIN_WIDTH`** (760px, `shared/lib/useElementWidth.ts`, replacing each table's own
  `FULL_TABLE_MIN_WIDTH`/`BILLING_TABLE_MIN_WIDTH` constant); a Cuotas plan's next-due instalment and
  a Facturación row's leading icon/header now follow the same rule. `InstallmentPlanTable` also lost
  its own duplicate `RowAction` icon-button in favor of the shared `Button variant="ghost"`, matching
  `TransactionTable`'s row actions. `BillingSection`'s wide table gained the same leading icon column
  and its row actions ("Pagar", "Modificar pago") became icon-only (`Banknote`/`Pencil`, accent-tinted
  for "Pagar" since it's the one action that moves money forward) instead of text buttons, to match
  the icon-only "Sincronizar pagos" already there. Also fixed in the same pass: `formatMoney`
  (`@finance/money`) resolved the bare `"es"` locale to Chilean Spanish's `"$95.000"` — `Intl.
NumberFormat("es", …)` has no currency-symbol mapping for CLP and fell back to the ISO code
  ("95.000 CLP"); `"es-CL"` resolves it (and disambiguates USD as "US$"), while CLF (the UF, which
  has no real symbol in any locale) correctly keeps its code.
  Amendment (dark-theme repaint from design handoff, 2026-07-17): `--background`/`--card`/`--border`/`--input`/`--muted`/`--muted-foreground`/`--primary-foreground`/`--destructive` were replaced with the exact hex from the handoff palette (`#0b1518`/`#0f1e21`/`#1e2e32`/`#283c41`/`#22343a`/`#8aa0a2`/`#08181b`/`#e08a8a` respectively); `--brand`/`--accent`/`--success` already matched and only got sub-degree hue rounding fixes. `--destructive-foreground` (dark) changed from white to a dark ink (`0 45% 10%`) because the handoff's danger red is light enough that white text on a _solid_ `bg-destructive` button would fail contrast — mirrors how `--primary`/`--accent` already pair a light base color with a dark "ink" foreground; the ~40 `text-destructive`/low-opacity-fill usages elsewhere were unaffected. New tokens from the same handoff, defined in both themes but **not yet consumed by any component** (available for future use — grep before assuming something already uses them): `--surface-2`/`--chip`/`--track`/`--border-2`/`--text-dim` (dark-named concepts; dark values are the handoff hex. **Light values were MISSING until 2026-08-13** — the light theme inherited `:root`'s dark ones, so `bg-chip`/`bg-surface2`/`bg-track`/`border-border2`/`text-dim` painted dark blocks with unreadable text in light mode, e.g. the account cards' icon tiles and type chips; every one of these now has an explicit `[data-theme="light"]` value. Any NEW token must be defined in BOTH blocks) and `--panel-bg`/`--viewer-bg` (light-named concepts from the handoff; dark theme falls back to `--surface-2`/`--card`). Exposed via Tailwind as `surface2`/`chip`/`track`/`border2`/`dim`/`panel`/`viewer`. Explicit hover hex (`primary-hover`/`accent-hover`) from the light-theme handoff were **not** wired in — `Button` still uses the `hover:bg-primary/90` opacity approach.
- **Boundaries:** keep the one-way dep rule; run `pnpm check:boundaries`. New domain → mirror an existing one (see `apps/api/README.md` / `apps/web/README.md` skeletons).
- **Commits:** only when the user explicitly asks.
- **`.env.example`:** lists EVERY variable the app reads, none commented out — required ones with an
  example value, optional ones EMPTY with the example in the comment above (empty must behave as
  unset in the code that reads it). A new variable is added there in the same change.
- **Markdown:** don't add `.md` files unless requested.

**Deferred (not yet implemented):** reading the old binary `.xls` in the importer (only `.xlsx`/`.csv`), duplicate detection on import, and remembering a confirmed column mapping per bank — see `docs/PENDING.md` (Movimientos §10). Also deferred: the credit-card billing-cycle configuration (statements are generated with the dates the user types) — `docs/PENDING.md` (Cuentas — facturación §0).

## Spec-Driven Development (SDD / Spec Kit)

This repo uses **GitHub Spec Kit** for feature work. Structure lives in `.specify/`
(templates, scripts, `memory/constitution.md`) and the workflow runs through the
`/speckit-*` skills: `constitution → specify → clarify → plan → checklist → tasks
→ analyze → implement`.

- **To build a feature the SDD way, use the `/sdd` skill** — it orchestrates the
  whole lifecycle end to end (crafts the specify prompt with the user, runs each
  command in order, holds review gates, asks when unsure). Don't run `implement`
  without an approved spec/plan/tasks chain.
- **Project principles** live in `.specify/memory/constitution.md` (**v2.15.4**). It supersedes
  ad-hoc practices; honor it in every plan and implementation.
- **Constitution v2.3.4 (2026-09-25) — `category` table-domain added** (global catalogue +
  `categoryId` FKs; Principle VIII's table count corrected to 29). See the `category` bullet above.
- **Constitution v2.1.0 (2026-09-03) — §VI domain count fixed (24), Principle VII gets its reference
  implementation.** specs/015 closed Principle VII (idempotent writes) end to end and fixed a
  preexisting drift in §VI's own text (its header said "23 domains" while a sentence below it said
  "21 table-domains use the four layers" — neither was ever accurate; replaced with a qualitative
  description that won't drift the next time a domain is added). See this document's `idempotency-record`
  domain bullet above for the mechanism itself.
- **Constitution v2.0.0 (2026-09-02) — identifiers, idempotency, isolation.** First MAJOR bump.
  Two new NON-NEGOTIABLE principles and three amended rules, all born from a read-only audit of
  how ids are shaped and exposed. **They describe the TARGET state; the code does not satisfy
  them yet** — the Sync Impact Report at the top of the constitution lists every known violation
  with `file:line`. Read it before assuming any of this is enforced.
  - **§II (Per-User Data Isolation)** dropped its legacy Next.js phrasing (`session.user.id`,
    `auth()` in `app/api/**/route.ts`) for the real mechanism: `JwtAuthGuard` + `@CurrentUser`,
    `userId` carried on every command/query, scoping applied to the Prisma query ITSELF, and the
    billing cron's `scope: "system"` command named as the sole exception. **New rule:** a FK that
    arrives in a request body MUST be ownership-verified BEFORE it is persisted — accepting a
    foreign reference is an isolation breach even when no read follows it yet — and an ownership
    resolver returning `null` MUST NOT be conflated with "the field was empty" (exactly what
    `create-installment-plan.handler.ts`'s `kindForCard` does with a foreign `cardId` today).
    Six write paths currently violate this; they are listed in the report.
  - **§VII Idempotencia de escrituras (new).** Every HTTP write MUST be retry-safe by one of three
    mechanisms, **declared explicitly in the feature's plan**: (a) terminal-state machine that
    rejects the replay, (b) natural key + unique constraint in Postgres, (c) client-supplied request
    identity + unique constraint, returning the first result. A `+= 1` counter, a keyless
    `createMany` and an unguarded timestamp re-stamp satisfy NONE. Writes that move balance, credit
    pool or instalment count MUST use (b) or (c) — (a) alone doesn't hold when the effect is a delta
    rather than an absolute state. Today the `CreditStatement` state machine and the wallet's unique
    constraints are the only real guards; `POST /transactions`, `/transactions/transfers`,
    `/import/transactions`, attachment upload and `POST /installments` are unprotected.
  - **§VIII Identificadores (new).** ONE row-identifier format across all 23 tables; two formats in
    the same column are forbidden (today `@default(cuid())` and runtime `randomUUID()` share the
    `id` columns). The format MUST be structurally validatable and **validated at the edge** before
    a command/query — today every path-param schema is a bare `z.string().min(1)`. Ids are never
    reused. Business identifiers (institution `code`, CBU, `RUT-`/`PSP-`/`AGF-` catalogue keys) are
    their own columns with their own validation and are NEVER the PK; re-keying one requires
    explicitly retiring the old key (`docs/CATALOGO_REGIONAL.md` rules 6-7). **An identifier is not
    authorization:** ownership is validated on every entry regardless of how unguessable the id is.
  - **Keyset cursor:** "opaque" stopped being a descriptive word. The cursor MUST carry a **MAC over
    its payload plus a version id**, and `INVALID_CURSOR` is what a failing MAC returns. Base64 is
    not opacity — `transaction-cursor.ts` is unsigned `base64url("<ISO>|<id>")` and one `atob`
    yields the raw PK.
  - **Object-storage keys** MUST be opaque and MUST NOT derive from any user or resource id: a key
    inside a presigned URL reaches the address bar, the `Referer` header and intermediate caches, so
    it is public surface. `attachment-policy.ts`'s `u/<userId>/t/<txId>/<attachmentId>-<slug>`
    violates this and is the only path by which a `userId` leaves the app outside the JWT.
  - **`plan-template.md`'s Constitution Check gained three data gates** (identifier format per new
    entity, idempotency mechanism per new write endpoint, ownership-verification point per
    body-supplied FK) — the section was generic before and enumerated no data rule at all.
  - **Known gap, recorded on purpose:** there is still NO clause on API versioning, deprecation or
    contract breaking changes. `/api/v1` is a naming convention with no policy behind it. Not urgent
    (zero external consumers: one SPA, one CORS origin, no published OpenAPI, no mobile client), but
    it must be decided before any consumer exists.
- **Architecture migration (specs/001):** the monorepo above was implemented on branch
  `001-api-frontend-monorepo` (the legacy single Next.js app was removed) and has **merged to
  `main`** (PR #1). See specs/001-api-frontend-monorepo/{plan,tasks}.md.
- **Keep memory in sync (mandatory):** on ANY relevant change — new dependency,
  convention, data-model/schema change, env var, command, routing/auth change, or
  new principle — update BOTH `.specify/memory/constitution.md` (principle-level,
  bump version) AND this `CLAUDE.md` (architecture/commands/conventions) in the
  same session. These are the canonical, living memory; stale docs are a defect.

<!-- SPECKIT START -->

Current plan (045 — implementado): specs/045-statement-autopay/plan.md
(Pago automático de la facturación y corrección de facturaciones cerradas; ver su punto arriba y
research.md R1–R10. **Verificado** (2027-01-01): unit de api, integración y e2e de los dominios
tocados contra Postgres desechable, web y contracts, y en Chromium real activar, cuadrar y responder
la pregunta al crear [esta última solo en escritorio].)

Prior plan (044 — implementado, pendiente de revisión en navegador): specs/044-custom-categories/plan.md
(Categorías personalizadas con ícono propio: columnas `userId`/`name`/`icon`/`nameKey` en `category`, `code` nullable; CRUD por persona, eliminación con reasignación, "+ Nueva categoría" en los selectores, plantilla crea categorías. Ver research.md R1–R12.)

Prior plan (043 — implementado, pendiente de revisión del contenido): specs/043-usage-guide/plan.md
(Guía de uso de mifik: paquete de fuente nuevo `@finance/help` con una página Markdown por sección
[13] e idioma, capturas reales en 4 variantes [escritorio/teléfono × claro/oscuro] generadas por
`pnpm help:shots` [Playwright + sharp, solo dev, contra la app local con el usuario demo], un solo
parser/renderer para el sitio [`/es/ayuda/`, `/en/help/`] y la app [`/help`, "?" en cada pantalla
que abre un panel lateral anclado, enlaces desde primeros pasos]; `User.helpSeenSections` +
`POST /auth/me/help/seen` para la marca de guía no vista. Ver research.md R1–R10.
**Verificado** (2026-11-21): `@finance/help` [32, catálogo real completo: 26 páginas, 15 capturas × 4],
contracts, api unit de `user` + integración/e2e de `user` contra Postgres desechable [48 archivos, 173],
web [126 archivos, 848: help, accounts, app, support, profile, i18n y las 13 secciones], landing
[160 unit + 187 de build], typecheck/lint (0 errores), `format:check`, `check:boundaries`, `prisma migrate
diff` sin diferencias; re-capturar una sección deja los archivos idénticos. **Pendiente**: registro de
Novedades (necesita el hash del commit), Lighthouse móvil, revisión del contenido por el dueño y la prueba
con una persona nueva (SC-006).)

Prior plan (042 — implementado): specs/042-support-messages/plan.md
(Formulario de soporte y sugerencias: tabla-dominio `support-message`, `POST`/`GET`/`DELETE
/support/messages`, límite 5/24 h sobre las reservas de idempotencia, aviso al equipo después del
commit con reintento, retención por clase [Producto anónimo, Ayuda borrada], web `/support` con
entradas en barra lateral, Perfil y errores. Ver research.md R1–R13.
**Verificado** (2026-11-20): contracts [226], api unit de user/support-message/session/
idempotency-record/infra [432], integración + e2e de support-message y delete-account contra Postgres
desechable [13; incluye trigger de `answeredAt`, aislamiento, borrar por clase, límite, 10 reintentos =
1 mensaje, borrar la cuenta], web profile/support/app/shared/i18n [265], typecheck api/web, lint sin
errores, `format:check`, `check:boundaries`. **No verificado**: envío real por Resend (solo
producción) y navegador real.)

Prior plan (041 — implementado): specs/041-passkey-attestation/plan.md
(Llaves de acceso verificadas contra el catálogo FIDO MDS: attestation `direct` sin exigirla; catálogo
bajado y verificado a diario con `verifyMDSBlob` de `@simplewebauthn/server/helpers` y guardado en la
tabla global nueva `authenticator-model`, cargada en `MetadataService`; llave verificada guarda modelo,
modelo comprometido [REVOKED + 4 estados de compromiso] se rechaza al registrar y, si pasa después, la
revisión diaria marca sus llaves, cierra sus sesiones [`session.passkeyId`] y avisa por correo; una
attestation inválida se reintenta como `none`. Ver research.md R1–R13.
**Verificado** (2026-11-05): api unit [user/infra/authenticator-model], integración + e2e de
authenticator-model/passkey/session/user contra Postgres desechable (registro verificado, sin
attestation y comprometido; revisión que marca, cierra la sesión abierta con la llave, avisa una vez y
no se repite; login y step-up con llave comprometida → 403), web profile + i18n, landing auth,
typecheck/lint/boundaries. **No verificado**: una llave física real ni la descarga del catálogo real
(los tests simulan la librería y el catálogo).)

Prior plan (040 — implementado): specs/040-mfa-options/plan.md
(Verificación en dos pasos más completa: regenerar los 10 códigos de recuperación tras un step-up, en
una transacción; "recordar este dispositivo" 30 días con cookie httpOnly `mfa_trusted` cuyo token solo
vive en la base como SHA-256 (tabla nueva `trusted-device`, máx. 10, olvidados al cambiar/recuperar
contraseña, desactivar MFA, cambiar de método o regenerar códigos); código de 6 dígitos por correo como
método alternativo a TOTP (tabla nueva `mfa-code` por canal, HMAC con llave HKDF de `MFA_ENCRYPTION_KEY`,
un código activo por propósito, 10 min, reenvío 1/min y 5/h, mismo contador de 5 intentos/15 min).
`user.mfaMethod`/`mfaPendingMethod`. Ver research.md R1–R15.
**Verificado** (2026-11-05): api unit de user/infra/mfa-code/trusted-device [317], integración + e2e de
user/session/trusted-device/mfa-code contra Postgres desechable [42 archivos, 144 tests: recordar
dispositivo, regenerar códigos, código por correo, reenvío limitado, bloqueo, cambio de método con
step-up], web profile + i18n [144], landing auth [45], typecheck api/web/landing, lint sin errores,
`check:boundaries`. **No verificado**: envío real por Resend (solo producción) y navegador real.)

Prior plan (039 — implementado): specs/039-primary-card-swap/plan.md
(Cupos por moneda en la cuenta y cambio de tarjeta principal: tabla nueva `account-credit-limit` [cupos
de la cuenta en otra moneda, uso derivado de todos sus movimientos]; la principal usa el 100% y no tiene
sub-topes; las adicionales tienen sub-topes `CardLimit` dentro del cupo; liquidaciones extranjeras sin
tarjeta; `POST /accounts/:id/cards/:cardId/make-primary` (forma a) y `/replace-primary` (forma c,
DEACTIVATE/DELETE con reemplazo existente o nuevo); invariante "exactamente una principal activa" +
índice único parcial. Base `fix/inactive-cards`. Ver research.md R1–R16.
**Verificado** (2026-11-01): contracts [accounts, 4 archivos], api unit [toda la suite], integración +
e2e de bank-account/account-credit-limit/credit-statement/transaction/import/user contra Postgres
desechable [68 archivos, 297 tests: incluye la migración, la concurrencia de replace-primary y el e2e
de las 5 historias], web accounts/transactions/import/dashboard/i18n [54 archivos, 337 tests],
typecheck api/web, lint, `format:check`, `check:boundaries`, `prisma migrate diff` sin diferencias.
**No verificado**: navegador real.)

Prior plan (035 — implementado, pendiente de revisión del contenido): specs/035-chile-guides/plan.md
(Guías de finanzas personales para Chile: sección pública `/es/guias/` + `/en/guides/` en el landing,
una colección de contenido de Astro [una carpeta por guía, un Markdown por idioma, frontmatter validado
al construir], índice de secciones, fuentes oficiales, fechas, "Equipo fik", aviso de información
general, CTA y JSON-LD `Article`. Primera guía: fecha de cierre y fecha de pago de la tarjeta (emisor
genérico, versión en inglés para extranjeros en Chile). Sin API ni dependencias nuevas. Ver
research.md R1–R9.
**Verificado** (2026-10-23): landing [154 unit + 133 de build], `astro check` 0 errores, lint, `format:check`, `check:boundaries`; publicar una guía de prueba sin `sources` detiene el build nombrando el archivo, completa aparece en índice y sitemap, y una dirección repetida falla; Lighthouse móvil local (índice y ambas guías) 100/100/96/100, LCP 1,5 s; a 360×640 la respuesta se ve sin scroll. **Revisión** (2026-10-25): texto de la primera guía revisado contra los decretos 44 y 75; footer por columnas, `/llms.txt`, página `/<lang>/ai/` y "Recursos para IA" en cada guía. Guías publicadas (2026-10-25): fecha de cierre y de pago, tarjetas adicionales y cupo compartido, línea de crédito vs tarjeta, compras en dólares, cuotas sin interés [etapas de la NCG 537 en el pago mínimo]; CuentaRUT descartada.)

Prior plan (036 — implementado): specs/036-custom-fields/plan.md
(Campos personalizados en los movimientos: tablas-dominio nuevas `custom-field` [4 capas, agregado
dueño de tipo/opciones/alcance/default] y `transaction-field-value` [valores tipados, "sin valor" =
sin fila]; filtro por campo en `GET /transactions`/`summary` resuelto por conjuntos de ids, nunca
por join; marcado en bloque idempotente con deshacer compare-and-set; columnas dinámicas en la
plantilla; P2 `POST /transactions/transfers/cover` ("Transferir pendientes"), revertido al borrar
el traspaso. Sección "Columnas propias" en el grupo Configuración de la barra lateral. Ver research.md R1–R14.
**Verificado** (2026-10-24): api unit + integration + e2e de los dominios tocados [222 archivos, 1301 tests, incluye 500 movimientos en bloque < 5 s, dos covers concurrentes = un traspaso, 2.000 filas importadas con campo ≤ 1,2× + 0,5 s], web [29 archivos, 191 tests en custom-fields, transactions, import, app, i18n], contracts, typecheck y lint de api/web, `check:boundaries`, `prisma migrate diff` sin diferencias. **No verificado**: navegador real.)

Prior plan (033 — implementado): specs/033-public-exchange-rates/plan.md
(Valor UF y dólar observado públicos en mifik.cl: 4 páginas estáticas [`/es/valor-uf/`,
`/es/dolar-observado/`, `/en/uf-value/`, `/en/dollar-rate/`] + bloque en el home, construidas con los
valores de un endpoint público nuevo de solo lectura `GET /public/exchange-rates` [mismo handler que el
de la app, sin guard, `Cache-Control` público, campo aditivo `first`]; rebuild programado del landing
dos veces al día [`landing-rates.yml`] y refresco del titular al abrir. Ver research.md R1–R10.
**Verificado** (2026-10-21): contracts [154], money [40], api unit/integration/e2e de `exchange-rate` [60, incluye la ruta pública sin sesión y la autenticada aún 401], web `exchange-rates` [26] + typecheck, landing [124 unit + 115 de build, con fixture y contra la API local], `astro check` 0 errores, lint, `format:check`, `check:boundaries`; build sin API (aviso) y con `EXCHANGE_RATES_REQUIRED=true` (falla); Lighthouse móvil local 100/100/100/100 en las 4 páginas. **No verificado**: el workflow programado en GitHub y las páginas en producción.)

Prior plan (032 — implementado): specs/032-account-emails/plan.md
(Correos de cuenta y de seguridad: verificación del correo al registrarse y al cambiarlo [registro de
correos por cuenta `user-email`: principal/pendiente/historial, borrable salvo el principal],
recuperación de contraseña por RUT [respuesta idéntica, enlace de 30 min, cierra sesiones, no salta el
segundo factor] y avisos de seguridad [solo a correos confirmados]. Envío en `apps/api/src/infra/email/`
[puerto + Resend vía fetch solo en producción; fuera de ella no se envía nada], enlaces
`email-token` [solo el hash, 48 h / 30 min] abiertos en páginas del sitio público. Ver research.md R1–R13.
**Verificado** (2026-10-11): api unit+integration de `user`/`user-email`/`email-token`/`session`/`infra` [295],
e2e de `user` e `infra` [85, incluye verificar, cambiar correo, recuperar contraseña y avisos], contracts [150],
client [16], web `app`/`profile`/`auth`/`i18n` [143], landing [61 unit + 69 de build], `pnpm typecheck`, lint
(0 errores), `format:check`, `check:boundaries`, `prisma migrate diff` sin diferencias, y el quickstart a mano
contra el API local (registro → correo capturado [en ese momento existía una captura local, retirada el mismo día] → verificar → replay rechazado → forgot 202 para RUT
existente e inexistente → reset → sesión vieja 401 → login con la nueva → aviso capturado). **No verificado**:
envío real por Resend (requiere producción) y las páginas en un navegador real.)

Prior plan (031 — implementado): specs/031-separate-landing/plan.md
(Separar el sitio público de la app: nueva `apps/landing` Astro estática en mifik.cl, páginas en
`/es/…` y `/en/…` con slugs en inglés y metadatos por página, sin React al cargar; el panel de acceso
[movido desde apps/web] se importa al abrirse e inicia sesión contra el API, luego redirige a
app.mifik.cl con `volver` [ruta, nunca token]. Paquetes de fuente nuevos `@finance/ui`,
`@finance/client`, `@finance/i18n`. API: `CORS_ORIGIN` como lista, `PASSKEY_RP_ID` opcional,
`locale` opcional al registrarse. La app queda `noindex` y redirige el acceso sin sesión a la landing.
Ver research.md R1–R14.
**Verificado** (2026-10-09): landing [48 unit + 65 de build, `astro check` 0 errores], web completo
[657/657], paquetes (contracts 145, client 13, ui 13, i18n 1), api unit de `user` [142] + e2e de
registro con `locale` [3] y CORS, `check:boundaries`. **No verificado**: navegador real y Lighthouse
(SC-003), sin herramienta de automatización.)

Prior plan (030 — implementado): specs/030-exchange-rates/plan.md
(Tipos de cambio: tabla global `exchange-rate` [USD observado y UF, un valor por moneda y día de Chile, `valueDate` distingue el "dato arrastrado"], cron 08:00–20:00 America/Santiago contra mindicador.cl, pantalla "Tipos de cambio", y sugerencias SIEMPRE editables de conversión en pago/prepago de facturación USD, equivalente en cuentas USD, patrimonio "≈ todo en CLP" y traspaso USD→CLP. Absorbe 028 US2 [pago USD con dos montos], que no estaba implementada. La regla "la app no convierte" pasa a "puede sugerir; nunca compara ni persiste una conversión sin confirmación". Ver research.md R1–R13.
**Verificado** (2026-10-08): `@finance/money` [36], `@finance/contracts` [144], api unit [828], integration [180/181: la
única falla, `idempotency-record` `deleteExpired`, es una carrera de tabla global entre suites en paralelo y pasa sola
9/9], e2e de los dominios tocados [125], web completo [694], `typecheck`, `lint` (0 errores), `check:boundaries`,
`vite build` y `nest build`. El registro se probó contra mindicador.cl real (365 días por moneda sembrados, fines de
semana y feriados arrastrados). **No verificado**: navegador real (sin herramienta de automatización) y `pnpm db:seed`
(borraría los datos locales; el bloque nuevo del seed —tope USD + períodos USD en la tarjeta BCI— solo se tipó).)

Prior plan (029 — implementado): specs/029-profile-settings-redesign/plan.md
(Perfil como ajustes por secciones: `/profile` pasa a rutas hijas `personal`/`security`/
`preferences`/`privacy` con índice = Resumen y comodín → `/profile`. `ProfileLayout` decide la forma
por el ancho de su contenedor (`PROFILE_PANES_MIN_WIDTH` = 820): dos paneles (navegación agrupada con
línea de estado + sección) o una columna (vista inicial con identidad, Resumen sin ajustes rápidos
y lista; cada sección como pantalla con "volver"). Resumen: protección en 3 etapas (contraseña → llave de acceso →
dos pasos) con siguiente paso realizable (sin soporte WebAuthn salta a dos pasos), completitud de
datos sobre 3 sin foto, hasta 3 sesiones abiertas + "y N más", ajustes rápidos de tema y ocultar
saldos. Lógica pura en `domains/profile/lib/profileStatus.ts`. Tema Claro/Oscuro/Sistema con
`shared/ui/theme-segmented.tsx`; se eliminan los placeholders inertes; "Eliminar cuenta" en Datos y
privacidad; edición sin guardar → `useBlocker` + "¿Descartar cambios?" (sin `beforeunload`). Solo
frontend: cero cambios de API, esquema o contrato. Ver research.md R1–R10.
**Verificado**: vitest de `domains/profile`, `shared`, `i18n`, `domains/landing` y `app` [218/218,
incluye rutas directas y comodín, forma ancha/angosta, acciones del Resumen, guard de "¿Descartar
cambios?" y paridad es/en], `tsc --noEmit`, `eslint`, `prettier --check`, `vite build`,
`check:boundaries`. **No verificado**: navegador ni teléfono reales (sin herramienta de
automatización): el cambio de forma al contraer la barra lateral y el desplazamiento a las anclas
solo están cubiertos por tests con el ancho simulado.)

Prior plan (028 — en planificación): specs/028-multi-currency-billing/plan.md
(Facturación separada por moneda: `CreditStatement.currency`, un período abierto por moneda anclado
al mismo `periodStart` y cerrado el mismo día; pago de una facturación en otra moneda con dos montos
— liquidado y debitado — que crea un ingreso de liquidación `Transaction.settlesStatementId` con la
tarjeta dueña del tope; traspaso manual de una facturación vencida a la moneda de la cuenta (cargo del
emisor en el período en pesos abierto), estado `TRANSFERRED`, reversible mientras el período en pesos
no se liquide. Ver research.md R1–R14. Web: con más de una moneda, `BillingSection` muestra una
pestaña estilo ventana por moneda (la de la cuenta primero, con el conteo de períodos sin liquidar) y
solo los períodos de la seleccionada; un deep link `?statement=` abre la pestaña de su moneda. Con una
sola moneda no hay pestañas.)

Prior plan (027 — implementado): specs/027-import-template/plan.md
(Plantilla oficial de importación en bloque: `.xlsx` generado en el navegador con `exceljs`
[dependencia nueva, solo web, bajo demanda] con las cuentas/tarjetas/categorías del usuario; hojas
Movimientos, Traspasos, Deudas, Pagos de deudas, Cuotas, Pagos de cuotas, Recurrentes, Metas y
Aportes. `POST /import/template/preview` (sin escribir) + `POST /import/template` (idempotente,
`import.template`, todo o nada en una `$transaction`). Cuotas de plan con crédito pagadas fuera de la
app nunca se facturan (`listUnbilledDueForPlans` + `paidAt: null`) y liberan cupo; modo de saldo por
cuenta "ya incluye" (ajusta saldo de apertura) / "súmalos". Ver research.md R1-R13.
**Verificado**: unit/integration/e2e de los dominios tocados [611/611, incluye 2.000 filas en
< 10 s], contracts [102/102], web `import` + i18n [70/70, incluye ida y vuelta real .xlsx con
exceljs → read-excel-file], typecheck, lint, `check:boundaries`, `pnpm audit --audit-level=high`.
**No verificado**: navegador real (sin herramienta de automatización) ni la migración completa
de `Finanzas Completo.xlsx` (SC-001), que requiere copiar la hoja a la plantilla a mano.)

Prior plan: specs/026-ipinfo-geolocation/plan.md
(Migrar geolocalización de sesiones a IPinfo con caché: `GeoIpLookup` (`user/application/
geoip-lookup.ts`) gana un segundo camino, preferido sobre el archivo `.mmdb` local de MaxMind
cuando está configurado — **IPinfo Lite** (`https://api.ipinfo.io/lite/{ip}`, gratis e
ilimitada, solo país+ASN — sin ciudad —, licencia CC BY-SA 4.0 que exige atribución visible).
Nuevo dominio-tabla **`ip-geolocation-cache`** (mismo trato mínimo que `idempotency-record`:
`domain/`+`infrastructure/` sin `presentation/`, más un `application/` acotado a un único
comando de purga) — tabla GLOBAL (sin `userId`, clave = IP exacta, `@@unique`) que
`GeoIpLookup` consulta ANTES de llamar a IPinfo y en la que escribe cada respuesta 2xx
genuina, con TTL fijo de **60 días** (clarificado con el usuario — punto medio del rango
30-90 días que traía el spec original, sin riesgo porque el plan Lite no tiene cuota que
cuidar), purgado por `IpGeolocationCachePurgeCron` (`EVERY_DAY_AT_5AM`, mismo patrón que
`IdempotencyCleanupCron`/`SessionCleanupCron`, offset para no competir con ninguno de los
dos). La interfaz pública `GeoIpLookup.lookup(ip): Promise<GeoLocation>` no cambia —
`SessionIssuer` no se entera del swap interno; verificado con la firma real de IPinfo Lite
contra la API viva (`country_code`, sin ningún campo de ciudad). **Prioridad de fuente,
nunca combinadas**: `IPINFO_TOKEN` configurado → IPinfo (+caché) es la ÚNICA fuente para esa
llamada; sin él, cae a MaxMind si `GEOIP_DB_PATH` sigue configurado; sin ninguno, sin país.
**Un fallo de IPinfo nunca se cachea** (red, timeout, status no-2xx — un token inválido
responde 403, confirmado contra la API real durante el research) — para que se autocorrija
en el siguiente login en vez de dejar una IP "envenenada" sin país por los 60 días completos;
esto es una decisión de diseño propia de esta implementación, más estricta que lo que el spec
exigía literalmente. `city` queda siempre `null` para toda sesión resuelta por este camino;
las sesiones ya guardadas con ciudad de MaxMind conservan su dato intacto, sin migración.
Nueva atribución visible en `SecuritySection.tsx` (Perfil → Seguridad), un enlace a ipinfo.io
bajo la lista de sesiones — resuelve explícitamente la pregunta de si esto es compatible con
una futura sección de suscripción de pago en la app: la geolocalización es una función de
seguridad esencial y su atribución nunca debe quedar condicionada a un plan pago. Sin cambio
de contrato HTTP ni dependencia nueva (`fetch` nativo de Node 20 — primera llamada de red
saliente de este backend hacia un servicio de terceros que no es S3, confirmado por auditoría
de `package.json`). **Verificado de punta a punta**: `pnpm --filter @finance/api test:unit`
[676/676, incluye los 9 casos nuevos de `GeoIpLookup`/`PurgeExpiredCacheHandler`],
`test:integration` [143/143, incluye los 5 casos nuevos del adapter Prisma de la caché],
`test:e2e` [175/175, sin caso nuevo — esta feature no agrega ningún endpoint HTTP],
`pnpm --filter @finance/web test` [374/374, incluye el caso nuevo de la atribución visible en
`SecuritySection`], `typecheck`, `lint` y `check:boundaries` limpios en ambos paquetes.
Validación manual contra la API real (con el `IPINFO_TOKEN` real del usuario, nunca
versionado): un registro real desde el entorno de desarrollo resolvió `country: "CL"`,
`city: null` para la sesión creada, y una fila de caché con `expiresAt` exactamente 60 días
después de `createdAt`; logins repetidos desde la misma IP (incluidos los de la propia suite
de tests, que comparte la IP de desarrollo) confirmaron el cache-hit — nunca más de una fila
para esa IP pese a cientos de logins de prueba. **No verificado en vivo, cubierto solo por
tests automatizados con mocks de `fetch`**: los escenarios de token inválido/red caída (el
403 real de un token inválido SÍ se confirmó por separado con `curl` directo contra la API de
IPinfo durante el research, pero no a través del flujo de login completo, que requeriría
manipular la IP del request más allá de lo que este entorno permite). Sin migración de datos
propia más allá de `db push` (dev-only).)

Prior plan: specs/025-passkey-management/plan.md
(Renombrar passkeys y autocompletado condicional: dos extensiones chicas sobre el dominio
`passkey` (specs/022). (1) `PATCH /auth/me/passkeys/:id` con `{name}` — `PasskeyRepositoryPort`
ganó `renameOwned(userId, id, name)` (ninguno de los métodos existentes servía:
`deleteOwned` borra, `updateCounterAndLastUsedWithTx` es solo para el bookkeeping de login);
`RenamePasskeyCommand`/`Handler` copian la forma exacta de `RemovePasskeyHandler` (sin
transacción, un `UPDATE` de una sola tabla). Web: `PasskeySection` gana un ícono de lápiz por
fila que convierte esa fila en edición inline (input + guardar/cancelar), sin modal nuevo —
renombrar no es destructivo, no necesita la fricción de un `ConfirmModal`. (2) Autocompletado
condicional en login: el mecanismo de login "discoverable" que specs/022 ya extendió el mismo
día (sin email, cuenta resuelta por `findByCredentialId`) YA es exactamente lo que la ceremonia
condicional necesita del backend — **cero cambios de API**. Solo cambia el frontend:
`webauthn.ts` gana `isConditionalMediationSupported()` (feature-detecta
`PublicKeyCredential.isConditionalMediationAvailable`, nunca lanza) y `toGetOptions` acepta
`{mediation, signal}`; `useAuth` gana `tryConditionalPasskeyLogin(signal)`, que traga cualquier
error internamente (nunca se muestra al usuario — el botón explícito sigue siendo el único
camino garantizado, FR-006/FR-007); `LoginRoute` dispara esa llamada en un `useEffect` al montar
(con su propio `AbortController`, cancelado en el cleanup y justo antes de que cualquiera de los
dos logins explícitos (contraseña o botón de passkey) se envíe, para que nunca compitan dos
`navigator.credentials.get()` a la vez — un segundo `get()` sin abortar el primero lanza
`InvalidStateError` por spec). El campo de email gana `autoComplete="username webauthn"`. Sin
cambio de schema, sin dependencia nueva (todo es API nativa del navegador). **Verificado de
punta a punta**: `pnpm --filter @finance/api test:unit` [667/667], `test:integration` [138/138,
incluye el nuevo `rename.integration.spec.ts`], `test:e2e` [175/175, incluye los 2 casos nuevos
en `passkey-management.http.spec.ts`], `pnpm --filter @finance/web test` [373/373, incluye 5
casos nuevos: 2 de renombrar en `PasskeySection.test.tsx` + 3 de autocompletado condicional en
`LoginRoute.test.tsx`], `typecheck`, `lint` y `check:boundaries` limpios en ambos paquetes.
Validación manual con `curl`+`psql` contra la API real confirmó renombrar de punta a punta
(éxito, rechazo por dueño ajeno, rechazo por nombre vacío). **No verificado**: la ceremonia de
autocompletado condicional en un navegador real (este entorno no tiene herramienta de
automatización de navegador ni un autenticador físico/biométrico disponible) — cubierto solo
por los tests con mocks de `PublicKeyCredential`/`navigator.credentials`. Sin migración de datos
propia.)

Prior plan: specs/024-revoke-sessions-on-change/plan.md
(Revocar sesiones al cambiar credenciales: cuando `POST /auth/me/password` o
`POST /auth/me/mfa/disable` completan con éxito, además cierran —dentro de la MISMA
transacción de Postgres que el cambio de credencial— todas las demás sesiones activas
del usuario, reutilizando el mismo mecanismo que ya usa `POST /auth/sessions/revoke-others`
(specs/023). El `sid` de la sesión que hizo el request (`AuthUser.sessionId`, ya expuesto
por `JwtAuthGuard`/`@CurrentUser()` desde specs/023) llegaba hasta el controller pero no se
reenviaba a `ChangePasswordCommand`/`DisableMfaCommand` — se agregó como tercer argumento
de ambos constructores, igual que ya hace `RevokeOtherSessionsCommand`. `SessionRepositoryPort`
ganó `closeAllExceptForUserWithTx(tx, userId, exceptId)` (no existía variante transaccional
— su doc-comment afirmaba que este dominio nunca la necesitaría, quedó corregido); la
variante no-transaccional ahora delega en ella pasando `this.prisma`, sin duplicar la
query. `ChangePasswordHandler` pasó de `persist(user)` sin transacción a
`persist(context: {user, currentSessionId})` con un `prisma.$transaction` propio (no tenía
ninguno antes); `DisableMfaHandler` ya tenía uno (User + MfaRecoveryCode) y solo ganó la
tercera llamada — si el cierre de sesiones falla, TODO se revierte (decisión de clarify:
atomicidad, no best-effort). Frontend: `ChangePasswordDialog` y `DisableMfaModal`
(`SecuritySection.tsx`) ganan un `FormNotice tone="warning"` (componente ya existente)
advirtiendo ANTES de confirmar que la acción cerrará las demás sesiones — sin ningún aviso
posterior (decisión de clarify: nada de toast/contador después, solo la advertencia
previa); `changePassword`/`disableMfa` invalidan la query `["sessions"]` en éxito, igual
que ya hacían `closeSession`/`revokeOtherSessions`. Sin cambio de contrato HTTP (mismos
endpoints, mismo body/response — el cambio es un efecto colateral interno) y sin
migración de schema (`Session` no gana columnas). Ver
`specs/024-revoke-sessions-on-change/research.md` para el detalle de cada decisión.
**Hallazgo de `/speckit-analyze` aplicado antes de implementar**: dos de los sub-casos de
test de integración pedían "forzar un error en el paso de sesiones" con un mock parcial
del repositorio — pero los tests de integración de este repo componen los adapters Prisma
REALES contra Postgres real, nunca mocks; el caso de atomicidad se dejó exclusivamente en
el nivel unit (con fakes de puerto), que es la capa correcta para inyectar ese fallo.
**Descubierto durante la implementación, sin relación con el plan**: los tests unitarios de
`revoke-other-sessions`/`list-sessions`/`close-session`/`session-issuer` tenían cada uno su
propio fake inline de `SessionRepositoryPort` (no uno compartido) — los cuatro necesitaron
el nuevo método `closeAllExceptForUserWithTx` agregado a su objeto fake para seguir
compilando, sin cambiar ningún comportamiento de esos tests. **Verificado de punta a
punta** (este entorno no tenía `node_modules` ni Postgres corriendo al empezar — se
instalaron dependencias, se levantó Postgres 16 local, se generó el cliente Prisma, se
corrió `db push` + `db:seed`): `pnpm --filter @finance/api test:unit` [665/665],
`test:integration` [136/136, incluye los 2 escenarios nuevos de 3-sesiones para
cambio de contraseña y desactivar MFA], `test:e2e` [173/173, incluye
`change-password.http.spec.ts` nuevo y el escenario de 2 sesiones agregado a
`mfa-disable.http.spec.ts`], `pnpm --filter @finance/web test` [368/368, incluye 4 casos
nuevos en `SecuritySection.test.tsx`], `typecheck`, `lint` y `check:boundaries` limpios en
ambos paquetes, `prettier --write` aplicado a los archivos tocados. Además, validación
manual end-to-end contra la API real levantada (`pnpm --filter @finance/api dev`): los 2
escenarios de `quickstart.md` (cambio de contraseña y desactivación de MFA, cada uno con 2
sesiones reales) confirmaron el comportamiento esperado por `curl`. Sin migración de datos
propia.)

Prior plan: specs/023-real-sessions/plan.md
(Sesiones y dispositivos reales: reemplaza el placeholder `EXAMPLE_SESSIONS` de
`SecuritySection` con tracking real. Cada login exitoso (password, con/sin MFA, o
passkey) crea una fila `Session` nueva, dominio-tabla propio sin `presentation/` (mismo
trato que `passkey`/`mfa-recovery-code`, compuesto en `user`); su `id` (UUID v7) viaja
como claim `sid` en AMBOS tokens (access y refresh) del login que la originó — algo que
hoy NO existe: `TokenIssuer` firma tokens completamente sin estado, sin ningún claim de
identidad de sesión, así que hoy es estructuralmente imposible revocar un dispositivo
específico. Cerrar una sesión es un DELETE real de la fila (sin soft-delete, sin
historial — decisión explícita del usuario en clarify), y `JwtAuthGuard` extiende la
MISMA consulta a BD que ya hace por request (hoy solo `User.status`) para además
verificar que la sesión del `sid` del access token siga existiendo — lo que logra
revocación "de inmediato" real (el access token ya emitido deja de servir en la
siguiente request, no solo en el próximo refresh) sin agregar un round-trip nuevo.
Rotar el refresh token (que `RefreshTokenHandler` ya hace en cada `/auth/refresh`)
reutiliza el mismo `sid` — es la misma sesión continuando, no una nueva — y desliza
`Session.expiresAt`/`lastUsedAt`. Dispositivo/navegador se derivan del `User-Agent` UNA
sola vez al crear la sesión (`ua-parser-js`, dependencia nueva solo en `apps/api`) y se
guardan ya como texto legible (`deviceLabel`, ej. "Chrome · Windows") — nunca
reparseados en cada lectura. País aproximado es **opcional y "inerte sin configurar"**,
mismo patrón que los adjuntos S3: lookup local (sin red) contra un archivo GeoLite2 vía
`maxmind` (dependencia nueva), ruta configurable por `GEOIP_DB_PATH` — sin la variable o
sin el archivo, las sesiones funcionan igual, solo sin país. Tres endpoints nuevos bajo
el `AuthController` existente (`GET /auth/sessions`, `DELETE /auth/sessions/:id`,
`POST /auth/sessions/revoke-others`) más `logout` extendido para borrar también la
sesión que cierra. Cron diario nuevo (`SessionCleanupCron`, mismo patrón que
`IdempotencyCleanupCron`) purga filas vencidas que nadie cerró a mano — defensa en
profundidad, ya que la propia consulta de listar filtra por `expiresAt` igual.
Explícitamente fuera de alcance: cambiar la contraseña o desactivar MFA NO revoca otras
sesiones existentes (decisión de producto aparte, no implícita en este pedido); nombrar
sesiones, notificar por dispositivo nuevo, límite de sesiones simultáneas y revocación
automática por comportamiento sospechoso quedan documentados como pendiente futuro. Ver
`specs/023-real-sessions/research.md` R1-R10 para el detalle completo de cada decisión.
**Hallazgos de `/speckit-analyze` corregidos antes de implementar**: (1) el chequeo nuevo
de `JwtAuthGuard` iba a hacer una SEGUNDA consulta (`Promise.all` sobre `user`+`session`
por separado) mientras el plan afirmaba "sin round-trip nuevo" — se corrigió a una sola
consulta real (`session.findUnique` con `include: {user: {select: {status}}}`, requiere
el lado inverso `Session.user` en el schema). (2) FR-001 del spec no nombraba el registro
de cuenta como evento que crea sesión, aunque `RegisterHandler` siempre lo hizo — se
amplió la redacción del FR. (3) el edge case explícito del spec ("cerrar la propia sesión
actual expulsa igual que cualquier otra") no tenía un test e2e dedicado — se agregó.
**Verificado de punta a punta**: `pnpm --filter @finance/api test:unit` [tests unitarios
incluidos en la corrida combinada, 789 unit+integration], `test:integration` [mismo
total, incluye los 4 escenarios nuevos: cerrar sesión + refresh posterior falla, revocar-
otras dejando 3→1, listar con `isCurrent` correcto, purgar solo las vencidas],
`test:e2e` [171/171, incluye 3 archivos nuevos: `list-sessions`, `close-session`
(con el escenario de autocierre), `revoke-other-sessions`], `pnpm --filter @finance/web
test` [363/363], `pnpm --filter @finance/contracts test` [86/86], `typecheck` y
`check:boundaries` limpios en ambos paquetes. **No verificado**: geolocalización real
contra un archivo GeoLite2 de verdad (este entorno no tiene una licencia MaxMind
configurada — el camino "inerte sin `GEOIP_DB_PATH`" es el único probado; el código de
lookup en sí (`GeoIpLookup`) se prueba solo indirectamente vía `SessionIssuer`'s propios
tests, que mockean el resultado del lookup). Sin migración de datos propia más allá de
`db push` (dev-only).)

Prior plan: specs/022-passkey-login/plan.md
(Llave de acceso (Passkey/WebAuthn), reemplazando el botón "Configurar" deshabilitado de
Seguridad. Nuevo dominio-tabla `passkey` (sin `presentation/` propia, igual que
`mfa-recovery-code` — compuesto desde `user`): `id`/`userId`/`name`/`credentialId` (identificador
de negocio, `@unique`, NUNCA el PK)/`publicKey`/`counter` (anti-clonado)/`transports`/`createdAt`/
`lastUsedAt`. Registro guardado (`/auth/me/passkeys/register-options`+`register-verify`) y login
público (`/auth/login/passkey-options`+`passkey-verify`), mismo patrón de dos pasos que specs/021
pero con una diferencia arquitectónica clave: **el login con llave NUNCA pasa por
`mfa_pending_token`** — entrega sesión completa directo, aunque el usuario tenga MFA (TOTP) activo,
porque la llave ya es su propio mecanismo de autenticación fuerte (decisión explícita del usuario
en el clarify). Anti-enumeración: `passkey-options` siempre responde la misma forma exista o no el
email, y `passkey-verify` reutiliza el `InvalidCredentialsError` (`INVALID_CREDENTIALS`) existente
para CUALQUIER fallo — nunca un código de error propio, para que sea indistinguible de una
contraseña incorrecta. Nueva dependencia `@simplewebauthn/server` (solo apps/api); el frontend NO
gana dependencia nueva — `navigator.credentials.create()/get()` son APIs nativas del navegador, con
un helper propio de ~30 líneas para codificar/decodificar base64url (mismo criterio que el QR de
MFA se mantuvo backend-only). El desafío (`challenge`) de cada ceremonia vive en una cookie httpOnly
firmada de 5 min (`PASSKEY_CHALLENGE_SECRET`, mismo mecanismo que `mfa_pending_token`) — sin agregar
infraestructura nueva (no hay Redis en este proyecto). `rpId`/origen esperado se derivan de la env
var YA EXISTENTE `CORS_ORIGIN`, sin variables nuevas. `CurrentUser` NO gana campos (a diferencia de
MFA) — la lista de llaves se consulta aparte vía `GET /auth/me/passkeys`. Ver
`specs/022-passkey-login/research.md` R1-R8 para el resto de las decisiones.
**Hallazgo de `/speckit-analyze`** (LOW, no bloqueante): el wiring exacto del botón "llave de
acceso" en `LoginRoute.tsx` no estaba fijado en el plan — se resolvió durante la implementación
como un segundo botón bajo el de "Iniciar sesión", deshabilitado hasta que el campo email tiene
contenido (reutiliza el mismo input de email del formulario de contraseña, sin un segundo campo).
Fuera de alcance, documentado en `docs/PENDING.md` §3: renombrar una llave existente, login sin
escribir nada (conditional UI / discoverable credentials), verificación de attestation del
fabricante. **Verificado de punta a punta**: `pnpm --filter @finance/api test:unit` [636/636],
`test:integration` [más los 4 nuevos de passkey, dentro de 924 combinados con e2e], `test:e2e`
[incluye la regresión crítica "bypasses MFA entirely even when the account has TOTP active"],
`pnpm --filter @finance/web test` [359/359], typecheck y `check:boundaries` limpios en ambos
paquetes, `prettier` aplicado. Sin migración propia más allá de `db push` (dev;
`PASSKEY_CHALLENGE_SECRET` agregado a `.env`/`.env.example`). **No verificado**: ceremonia WebAuthn
real en navegador con un autenticador físico/biométrico — los tests (unit/integration/e2e) stubean
`verifyRegistrationResponse`/`verifyAuthenticationResponse` de `@simplewebauthn/server` porque
simular un autenticador real (keypair ECDSA + CBOR) está fuera de proporción para esta suite; este
entorno tampoco tiene herramienta de automatización de navegador disponible.)
**Extensión rápida el mismo día (2026-09-18, sin spec propia): login discoverable/"usernameless"**
— lo que specs/022 había dejado fuera de alcance como "conditional UI" queda parcialmente resuelto:
el botón "Iniciar sesión con llave de acceso" ahora funciona con el campo email VACÍO — el
navegador ofrece su propio selector de cuentas sobre cualquier llave residente para el sitio
(`StartPasskeyLoginCommand.email` pasa a ser opcional; sin email, `generateAuthenticationOptions`
se llama SIN `allowCredentials`, dejando que el navegador decida). La pieza nueva es distinguir, en
`VerifyPasskeyLoginHandler`, dos motivos distintos para un `userId: null` en la cookie de desafío
— "el email no tenía llaves" (debe rechazar, FR-005a) vs "no había email que resolver" (debe
resolver la cuenta desde la propia credencial que el navegador devolvió) — por eso
`PasskeyChallengePayload`/`VerifyPasskeyLoginCommand` ganan un campo `discoverable: boolean`
explícito en vez de inferir la intención del mero `userId === null`, que antes significaba una sola
cosa y ahora significaba dos. La seguridad no se debilita: adivinar un `credentialId` válido sigue
siendo criptográficamente inviable sin importar si hubo email o no. Si el usuario SÍ escribe su
email, el comportamiento acotado a esa cuenta (specs/022 original) sigue intacto sin cambios.
**Sigue pendiente** (`docs/PENDING.md` §3): la sugerencia automática vía autocompletado del propio
input de email (`mediation: "conditional"`) — hoy sigue haciendo falta apretar el botón explícito.
Verificado: `pnpm --filter @finance/api test:unit`/`test:integration`/`test:e2e` [927 combinados],
`pnpm --filter @finance/web test` [360/360], typecheck y `check:boundaries` limpios.)

Prior plan: specs/021-mfa-totp/plan.md
(MFA real vía TOTP, reemplazando el switch decorativo "Verificación en dos pasos". `User` gana
`mfaEnabled`/`mfaSecretEncrypted` (AES-256-GCM, cifrado solo en `PrismaUserRepository`, nunca en el
dominio)/`mfaFailedAttempts`/`mfaLockedUntil`; dominio-tabla nuevo `mfa-recovery-code` (10 códigos
hasheados con bcrypt por activación, marcado-usado atómico `UPDATE ... WHERE usedAt IS NULL`).
Handshake de login en dos pasos: `POST /auth/login` con MFA activo devuelve `{mfaRequired:true}` +
cookie httpOnly `mfa_pending_token` (5 min, secreto de firma propio `MFA_PENDING_TOKEN_SECRET`,
nunca `JWT_ACCESS_SECRET`) en vez de sesión; `POST /auth/login/mfa-verify` (sin guard) valida un
único campo que acepta TOTP o código de recuperación. Límite de intentos: 5 códigos inválidos →
bloqueo 15 min (`MfaLockedError`, primer uso de `429` en `DomainError.httpStatus`, confirmado seguro
sin tocar `AllExceptionsFilter`, que ya lee el status genéricamente). Nuevas deps `otpauth`+`qrcode`
(solo apps/api — el QR se genera server-side como data URL, sin dependencia nueva en el frontend).
Desactivar exige reingresar contraseña (mismo patrón que "Eliminar cuenta"). Fuera de alcance,
documentado como pendiente en `docs/PENDING.md` §3b: MFA por email/SMS, "recordar este
dispositivo", regenerar códigos de recuperación sin desactivar/reactivar completo.
**Hallazgo crítico de concurrencia, corregido antes de cerrar la feature** (no estaba en el plan
original): el diseño inicial de `VerifyMfaLoginCommandHandler` leía el `User` fuera de cualquier
lock (`repo.findById`) y auto-persistía el contador de intentos fallidos directamente en `handle()`
— dos intentos de MFA concurrentes con código inválido podían ambos leer `mfaFailedAttempts=0` y
ambos escribir `1`, subcontando la propia carrera que el rate-limit existe para frenar (la misma
familia de bug que `debt`'s `register-payment` tuvo antes de specs/015). Se agregó
`UserRepositoryPort.findByIdForUpdateWithTx` (`SELECT ... FOR UPDATE`, mismo mecanismo que `debt`'s
`findOneForUpdateWithTx`) y el handler se reescribió para correr todo el ciclo lectura-validación-
escritura dentro de una sola `prisma.$transaction`, retornando un `Outcome` discriminado en vez de
lanzar DENTRO de la transacción (lanzar ahí habría revertido el incremento del contador que el
camino de falla necesita conservar) — el error de dominio correcto se lanza recién DESPUÉS de que
la transacción confirma. Verificado con un test de integración que lanza 5 intentos inválidos
concurrentes contra un contador fresco: sin el fix el conteo final quedaba mal, con el fix da
exactamente 5 y la cuenta quedó bloqueada. Ver `specs/021-mfa-totp/research.md` R1-R10 para el resto
de las decisiones técnicas (incluida la excepción de auto-persistencia en el camino de error,
R8, que sigue vigente — solo se le agregó el lock de fila). **Verificado de punta a punta**:
`pnpm --filter @finance/api test:unit` [617/617], `test:integration` [121/121, incluye el test de
concurrencia del rate-limit y el de doble-uso de un código de recuperación], `test:e2e` [153/153,
incluye 4 archivos nuevos cubriendo las 4 historias de usuario], `pnpm --filter @finance/web test`
[351/351, incluye `LoginRoute.test.tsx` nuevo y la suite "SecuritySection — MFA" nueva], typecheck y
`check:boundaries` limpios en ambos paquetes; `prettier --write` aplicado a los archivos tocados.
**No verificado visualmente en navegador** — este entorno no tiene herramienta de automatización de
navegador disponible. Sin migración de datos propia más allá de `db push` (dev; `MFA_ENCRYPTION_KEY`/
`MFA_PENDING_TOKEN_SECRET` agregados a `.env`/`.env.example`).)

Prior plan: specs/020-profile-financial-settings/plan.md
(Rediseño de "Personalización financiera" en el perfil. Elimina por completo "Inicio del ciclo
mensual" (`User.billingCycleStartDay`) y "Presupuesto mensual objetivo" (`User.monthlyBudgetTarget`)
— columna, contrato y endpoint, no solo UI — y el switch decorativo "Redondeo para ahorro" (nunca
persistía). Implementa de verdad "Monedas extra" (`User.extraCurrencies`): todo selector de moneda
de la app (crear/editar cuenta, tope de tarjeta, transacción, meta de ahorro, recurrente, plan de
cuotas, deuda) se acota al universo `preferredCurrency + extraCurrencies` del usuario logueado —
colapsando a un valor de texto estático (sin desplegable) cuando no hay monedas extra — vía un hook

- componente compartido nuevos en `domains/reference/` (`useAllowedCurrencies`/`CurrencyField`), en
  vez de editar cada uno de los 8 formularios por separado. **Bloqueo nuevo, decisión explícita del
  usuario**: no se puede quitar una moneda de `extraCurrencies` mientras algún registro del usuario la
  esté usando — 8 puertos de solo lectura nuevos (`CurrencyUsageLookupPort`, uno por tabla con columna
  `currency`: `bank-account`, `transaction`, `installment-plan`, `debt`, `savings-goal`,
  `savings-entry`, `recurring-expense`, `card-limit`), mismo patrón que `BankAccountLookupPort.
accountOwned`, consultados por `UpdatePreferencesHandler` antes de aplicar el patch — nunca dentro
  del agregado `User`, que se mantiene puro. Nuevo error `CURRENCY_IN_USE` (409). Implementa de verdad
  "Ocultar saldos" (`User.hideBalances`): `MaskedAmount` (hoy sin capacidad de revelar) gana un toggle
  tipo switch **independiente por monto** (estado local, sin store global, se resetea al salir de la
  vista) y su cobertura se amplía de "solo patrimonio neto + tarjetas de cuenta" a también el saldo de
  cuenta en su vista de detalle y **toda** cifra de dinero de Ahorros (ahorrado, objetivo, ritmo,
  faltante — sin distinguir saldo real de cifras de planificación). Explícitamente NO se toca
  Movimientos, Deudas, Recurrentes ni Cuotas/Facturación. Sin validación de moneda en el backend al
  crear/editar registros (la restricción es solo de qué se _ofrece_ en los selectores, FR-005 del
  spec dice "ofrecer", no "validar") — decisión de alcance para no expandir la feature a una regla de
  integridad de datos no pedida. `budgetAlertThreshold` (sección Notificaciones, distinta de
  "Personalización financiera") queda fuera de alcance a propósito. Sin migración (`db push`).
  **Hallazgos de `/speckit-analyze` corregidos antes de implementar**: (1) `debt` y `recurring-expense`
  eran los únicos 2 de los 8 dominios sin `*.data.module.ts` propio (todo el repositorio vivía en el
  módulo de orquestación) — se extrajeron primero (mismo tratamiento que `installment-plan` en
  specs/014) para que `user.module.ts` no tuviera que importar el módulo de orquestación completo solo
  para llegar al puerto nuevo. (2) El Panel mostraba dinero sin enmascarar en 3 de sus 4 widgets
  (`MonthFlowCard`, `CategoryDonut`, `UpcomingPaymentsCard`) — solo `NetWorthCard` estaba cableado;
  los tres se sumaron a la cobertura de `MaskedAmount`. Varios textos de Ahorros mezclaban un monto con
  texto no-monetario en una sola clave i18n interpolada (`noteWithClosed`, `paceValue`, `groups.count`,
  `status.complete/overdue/shortOnPace`) — se partieron en pares prefix/suffix (es+en) para poder
  enmascarar solo la cifra sin ocultar el texto alrededor. **Migrar los 8 formularios a `CurrencyField`
  rompió 7 archivos de test** que instanciaban esos componentes sin `AuthProvider` (ahora requerido
  por `useAllowedCurrencies`) o con un fixture de usuario sin `extraCurrencies` — todos corregidos
  (mock de `authApi.me` + `waitFor` donde hacía falta). **Verificado de punta a punta**: `pnpm --filter
@finance/api test:unit` [592/592], `test:integration` [acotado a los 9 dominios tocados, 71/71] y
  `test:e2e` [140/140, incluye el nuevo escenario `CURRENCY_IN_USE`]; `pnpm --filter @finance/web test`
  [266/266]; `pnpm --filter @finance/contracts test` [86/86]; `typecheck` y `check:boundaries` limpios
  en ambos paquetes; `prettier --check`/`--write` acotado a los archivos tocados. **No verificado
  visualmente en navegador** — este entorno no tiene herramienta de automatización de navegador
  disponible (documentado en `docs/PENDING.md` §9). Ver
  `specs/020-profile-financial-settings/{spec,research,data-model,tasks}.md` para el detalle completo.)

Prior plan: specs/019-credit-card-prepayment/plan.md
(Prepago de tarjeta de crédito: permitir abonar contra el período OPEN de una cuenta CREDIT_CARD
antes de que cierre, sin esperar una facturación ya cerrada. `CreditStatement` gana
`prepaidAmount` (acumulador), restado dentro de `totalFor()` — así el período OPEN y una eventual
facturación PENDING derivada ya muestran la deuda neta sin ningún job adicional.
**Hallazgo del research**: `OpenState.canPay()` ya era `true` y `BillingSection` ya ofrecía "Pagar"
sobre el período abierto, pero `CreditStatement.payTowards()` SIEMPRE cierra/liquida el período al
pagar — por eso el prepago necesita un método de dominio nuevo (`changePrepayment`, con gate de
estado `canPrepay()` solo para CREAR uno nuevo, sin gate para editar/eliminar uno existente) en vez
de reutilizar `payTowards`. `Transaction` gana `prepaymentStatementId`/`prepaymentAccountId` (FK +
denormalizado, sin `@unique` — un período admite varios prepagos); `transactions.sourceOf()` gana
`CREDIT_CARD_PREPAYMENT`. Nuevo `POST /accounts/:id/credit-statements/:statementId/prepay`
(idempotente, mismo patrón que `.../pay`). **Decisión explícita del usuario**: el movimiento de un
prepago es editable/eliminable como cualquier otro (no de solo lectura como una cuota de
instalment) — "esto es finanzas personales, el usuario debe poder revertir/editar/borrar cualquier
cosa que registró" — por lo que `UpdateTransactionHandler`/`RemoveTransactionHandler` ganan una
transacción cross-agregado (`transaction`+`credit-statement`+`bank-account`) SOLO para este caso,
reutilizando `CreditStatement.syncAmount()` para reconciliar una facturación ya cerrada. Frontend:
`TransactionFormPanel` gana un tercer modo de UI "Prepagar" (junto a "Gasto", no un `TransactionType`
nuevo — mismo trato que ya tiene "Traspaso"), exclusivo de cuentas CREDIT_CARD; `BillingSection`'s
botón "Pagar" sobre el período OPEN se reemplazó por "Prepagar" (abrir `TransactionCreateModal` en
modo `PREPAY`), tanto en la tarjeta protagonista como en la fila de la tabla ancha — ya no se puede
liquidar el período abierto por accidente desde ahí. Sin dominio nuevo (vive en
`credit-statement`+`transaction` existentes); sin migración de datos (`db push`).
**Hallazgo de `/speckit-analyze` (crítico, corregido antes de implementar)**: el diseño original de
`PrepayOpenPeriodHandler` leía el `CreditStatement` en `loadContext` (fuera de transacción) y
computaba `grossTotal` sin bloqueo — dos prepagos concurrentes con `Idempotency-Key` distintas
podían ambos validar contra el mismo remanente y juntos exceder lo debido, exactamente el bug que
`debt` (specs/015) ya tuvo con `register-payment`. Se agregó `CreditStatementRepositoryPort.
findByIdForUpdateWithTx` (`SELECT ... FOR UPDATE`, mismo mecanismo que `debt`'s
`findOneForUpdateWithTx`), releído DENTRO de la transacción justo antes de `changePrepayment`. **Un
segundo bug de la misma familia apareció recién al escribir el test de concurrencia** (T023b): el
lado de la CUENTA (`context.account.adjustCreditUsed(...)` + `accountRepo.saveWithTx(...)`, una
escritura ABSOLUTA desde una lectura anterior al lock) perdía decrementos bajo concurrencia aunque
el lado del `CreditStatement` ya serializara correctamente — corregido usando
`incrementCreditUsedWithTx` (delta atómico a nivel de fila), el mismo mecanismo que
`reconcilePrepaymentWithTx` (la reversión de un prepago editado/eliminado, spec 019 FR-012/013) ya
usaba. Verificado con un test que lanza 5 prepagos simultáneos contra un remanente que solo alcanza
para 3: antes del fix el `creditUsed` final quedaba mal (el último commit ganaba, no el acumulado
real); después, exactamente 3 se aceptan y `creditUsed`/`prepaidAmount` cuadran al centavo.
Ver `specs/019-credit-card-prepayment/research.md` R8 para el detalle completo. **Verificado**:
`pnpm --filter @finance/api test:unit` [819/819 unit+integration+e2e combinados],
`pnpm --filter @finance/web test` [324/324], typecheck y `check:boundaries` limpios en ambos
paquetes. **Deuda de test conocida** (documentada, no bloqueante): no se escribió un e2e HTTP
dedicado para `POST .../prepay` (T021) — la cobertura equivalente existe vía el test de integración
que ejercita el handler completo contra Postgres real, incluida la concurrencia; y los tests
específicos de US3 (T042-T044: cierre normal + pago de una facturación con prepagos previos) no se
escribieron como archivos nuevos — el comportamiento se apoya enteramente en el cambio de
`totalFor()` (T011), ya cubierto por la suite completa existente de `pay-credit-statement`/
`sync-statement`/`generate-statements`, que sigue en 100% verde sin cambios propios.)

Prior plan: specs/018-savings-redesign/plan.md
(Rediseño de la vista Ahorros con progreso/ritmo/proyección reales, y extensión de
`savings-goal`/`savings-entry` para que los aportes y el cierre de una meta con destino "retirar a
cuenta" muevan dinero real. **Backend**: `SavingsGoal` gana `notes`, y un ciclo de vida
abierta/cerrada — `closedAt` + `closeDestination` (`WITHDRAW_TO_ACCOUNT`/`FREE_SAVINGS`/
`TRANSFER_TO_GOAL`) + bookkeeping de reversión plano (`closeAccountId`/`closeTransactionId`/
`closeAmount`, solo para retirar-a-cuenta; `closeTargetGoalId`, solo para traspaso) — mismo patrón
reversible que `Debt.lastPayment*`. `SavingsEntry` gana `bankAccountId` (FK real, `onDelete:
SetNull`) y `transactionId` (bookkeeping plano); `Transaction` gana `savingsEntryId` (`@unique`,
1:1) y `savingsGoalId`, y `transactions.sourceOf()` dos casos nuevos (`SAVINGS`/
`SAVINGS_WITHDRAWAL`). **Un aporte es un EXPENSE real** en la cuenta de origen
(`CreateSavingsEntryHandler`, `BaseIdempotentCommandHandler`, operación `savingsEntry.create`
extendida); editar/eliminar un aporte (`savingsEntry.update`/`.remove`, ahora también idempotentes)
revierte el movimiento anterior antes de aplicar el nuevo. **Cerrar con "retirar a cuenta"** crea un
INCOME real por el `savedAmount` completo y es reversible con "reabrir" (`CloseSavingsGoalHandler`/
`ReopenSavingsGoalHandler`, operaciones `savingsGoal.close`/`.reopen`); cerrar con "ahorro libre" o
"traspaso a otra meta" solo reasigna `SavingsEntry.savingsGoalId` en bloque
(`reassignGoalWithTx`), sin mover saldo — y **no** se revierte al reabrir (limitación documentada a
propósito). Cerrar solo está permitido si la meta está cumplida o vencida
(`isSavingsGoalCloseable`, mismo criterio server-side y client-side). Un aporte de una meta cerrada
queda congelado (`SAVINGS_GOAL_CLOSED`) hasta reabrir — mismo patrón "freeze after event" que
`InstallmentPlan.applyUpdate`. La moneda de una meta se bloquea (`SAVINGS_GOAL_CURRENCY_LOCKED`) en
cuanto tiene algún aporte. `savedAmount`/`pace` son SIEMPRE derivados (nunca declarados): `pace` es
el promedio de aportes reales de los últimos 3 meses calendario completos (o desde la creación de
la meta si es más joven, mínimo 1 mes — `savings-pace.ts`), compuesto vía
`SavingsEntryRepositoryPort.sumsByGoal` en un mapper compartido (`savings-goal-dto.mapper.ts`) para
que list/get/close/reopen nunca puedan mostrar cifras distintas. Nuevo `GET /savings/summary`
(mismo rol que `GET /transactions/summary`). Nuevo leaf `SavingsGoalDataModule` (deuda estructural
preexistente cerrada). **Frontend**: `SavingsRoute` reescrita — tarjeta de total + barra apilada,
grupos En curso/Fuera de plazo/Cumplidas, bloque de metas cerradas colapsable, ahorro libre, y 4
paneles laterales nuevos (detalle, crear/editar, registrar aporte, cerrar con destino). Identidad
visual (ícono/color) por meta es 100% determinística por hash del id (`goalVisual.ts`) — no hay
columna ni elección del usuario. Estado/agrupación/proyección/aporte-necesario se calculan
client-side (`savingsMetrics.ts`) a partir de los primitivos que expone el backend, mismo split que
`recurringMetrics.ts`. Sin librerías nuevas. **Deuda de test conocida**: no se escribieron archivos
de integration test dedicados para `GET /savings/goals`/`GET /savings/summary` (T024/T025 de
specs/018) — la cobertura equivalente existe vía e2e (`test/e2e/savings/*.http.spec.ts`), pero falta
el nivel de integración puro. Verificado de punta a punta: `pnpm --filter @finance/api test:unit`
[591/591], `test:integration` [86/86], `test:e2e` [146/146], `pnpm --filter @finance/web test`
[326/326], `typecheck`, `lint` y `check:boundaries` limpios en ambos paquetes; smoke test manual vía
curl contra la API real (`login`, `GET /savings/summary`, `GET /savings/goals`) confirmó las cifras
esperadas contra el seed. **No verificado visualmente en navegador** — este entorno no tiene
herramienta de automatización de navegador disponible.)

Prior plan: specs/017-opaque-identifiers/plan.md
(Firmar el cursor de paginación de movimientos y hacer opaca la storage key de los adjuntos —
puntos 5 y 6 de la deuda de conformidad con la constitución v2.0.0. **Cursor**: `transaction-cursor.ts`'s
`encodeCursor`/`decodeCursor` pasan de `base64url("<fecha>|<id>")` sin firma a
`base64url("<versión>|<fecha>|<id>") + "." + base64url(HMAC-SHA256(secret, payload))` — el número de
versión va DENTRO del payload firmado (no como prefijo sin firmar) para que un intento de downgrade
de versión también quede cubierto por el MAC. Verificación por `crypto.timingSafeEqual` (constante en
tiempo). Cualquier MAC que no calce o versión no reconocida → `InvalidCursorError` (el mismo error de
dominio que ya existía, `INVALID_CURSOR` — esta feature amplía qué lo dispara, no su forma). Secreto
nuevo **`CURSOR_SIGNING_SECRET`** (mismo patrón que `JWT_ACCESS_SECRET`, un solo secreto estático, sin
soporte de rotación por ahora — decisión explícita del dueño del producto) leído vía un helper nuevo
`infra/config/cursor.config.ts`'s `getCursorSigningSecret(config)`, mismo patrón que `readS3Config`:
las funciones del cursor siguen siendo puras (reciben el secreto como parámetro), y es
`ListTransactionsQueryHandler` quien lo resuelve una vez vía `ConfigService`. **Storage key**:
`storageKeyFor` deja de construirse desde `userId`/`transactionId`/`attachmentId`/slug del nombre de
archivo y pasa a ser un `randomUUID()` (v4) plano — **no** el `generateRowId()` (UUID v7) que
specs/016 unificó para las filas, a propósito: v7 embebe un timestamp de 48 bits que filtraría la
hora de subida, y el objetivo acá es que la clave no revele nada extraíble, ni siquiera eso.
`fileName` sigue en su propia columna, nunca se leyó desde la storage key. Sin migración de datos
(ninguna feature de esta toca el schema; specs/016 sí necesitó `db:reset`, ésta no) y sin cambio de
contrato HTTP en ninguna de las dos superficies — solo cambia qué input se rechaza (cursor) y qué
contiene la clave interna (adjuntos), nunca la forma de la respuesta. Punto 7 (versionado de API)
descartado explícitamente por el dueño del producto — sin consumidores externos. **Estado: 017
implementado** (T001-T015; contrato de comportamiento, dominio, tests unitarios/integración/e2e,
docs [`PENDING.md` puntos 5-6 cerrados, nota de contradicción en `specs/010/data-model.md`] y
constitución en v2.3.0. Verificado de punta a punta contra una Postgres real:
`pnpm --filter @finance/api test:unit` [561/561], `test:integration` [85/85], `test:e2e` [141/141,
incluye los casos nuevos de cursor firmado y storage key opaca], `typecheck`, `lint`,
`check:boundaries` y `format:check` [limpio salvo 3 warnings preexistentes en el markdown de esta
misma spec, sin relación con el código]).)
Prior plan: specs/016-unified-row-ids/plan.md
(Unificar el identificador de fila en las 24 tablas: UUID v7 en todas partes, reemplazando tanto
el `@default(cuid())` del schema como los 5 sitios de runtime que acuñaban su propio id con
`randomUUID()` (v4) — `pay-credit-statement.handler.ts`, `pay-installment.handler.ts`,
`create-transfer.handler.ts`, `upload-attachment.handler.ts`, `create-installment-plan.handler.ts`.
Cierra los puntos 1 y 2 de la deuda de conformidad con la constitución v2.0.0 (Principio VIII).
Prisma 7 genera `uuid(7)` en el cliente (no depende de una función nativa de Postgres — funciona
igual en el `postgres:16-alpine` de CI/dev); los 5 sitios de acuñado explícito pasan a un helper
compartido nuevo (`apps/api/src/infra/id/generate-row-id.ts`, paquete `uuid`) porque necesitan el
valor ANTES del insert (una referencia cruzada en la misma transacción, o un valor no-PK como
`transferGroupId`) — un default de schema no alcanza para esos casos. Validación en el borde:
schema zod compartido nuevo **`rowId`** (`packages/contracts/src/common/row-id.ts`,
`z.uuidv7()` — estricto a la versión 7, un UUID v4 bien formado también se rechaza) reemplaza
`z.string().min(1)` en los 13 archivos de path-params y en los ~62 campos id de los schemas de
dominio; `ZodValidationPipe`/`ZodParamsPipe` ganan un chequeo de `meta({errorCode})` (vía
`zod-issue-meta.ts`, que camina el schema hasta el campo que falló) para mapear cualquier falla de
`rowId` a un único código compartido **`INVALID_ID_FORMAT`** (con `field`), sin tocar el resto de su
comportamiento. **No resuelve la fragilidad de orden de rutas** (`summary`/`transfers/:groupId`
antes de `:id`) — Nest decide el ruteo por orden de declaración antes de que corra cualquier
validación de formato, así que la convención de declarar rutas literales primero sigue siendo
necesaria tal cual. Sin migración de datos (no hay producción; `db push` + `db:seed`). Actualiza
`specs/009/quickstart.md`'s SC-007 para que verifique comportamiento real en vez de pasar trivialmente.
**Alcance extendido el mismo día por decisión del dueño del producto (User Story 4): cierra también
el punto 3 completo** (§II, las cinco FK del cuerpo que se persistían sin verificar ownership) —
`import`/`investments`/`recurring` (`bankAccountId`) e `installments` (`paymentAccountId` y
`cardId`) ahora verifican pertenencia antes de persistir. Puerto nuevo **`BankAccountLookupPort.
accountOwned(userId, accountId)`** (`bank-account/domain/ports/bank-account-lookup.port.ts`, mismo
patrón liviano que `CountryLookupPort`), inyectado en 4 dominios; `installment-plan` reutiliza el
`BankAccountRepositoryPort.findById` que ya tenía inyectado. El caso `cardId` no necesitaba puerto
nuevo — `kindForCard` ya escopeaba por `userId`, el bug era la conflación en el handler entre "no
vino tarjeta" y "tarjeta ajena" (ambas devuelven `null`); ahora se distinguen antes de aplicar la
regla de negocio, lanzando `CardNotFoundError` en el segundo caso. `POST /transactions` y
`POST /wallet` se verificaron como ya correctos (no tocados) — la auditoría original los citaba como
el patrón a espejar, no como violaciones.)
Prior plan: specs/015-idempotent-money-writes/plan.md
(Reintentos y doble envío no pueden duplicar dinero. Diez operaciones que registran o mueven dinero
pasan a aceptar una **clave de idempotencia generada por el cliente** (header `Idempotency-Key`), y el
servidor recuerda cada intento con su resultado: repetir un intento devuelve la misma respuesta sin
efecto adicional, mientras que dos operaciones distintas que se parecen —dos cafés iguales— siguen
entrando las dos, porque la identidad la da la clave y **nunca** el contenido. Ésa es la tensión que
descarta la forma (b) del principio VII: cualquier llave natural sobre monto/fecha/cuenta/descripción
bloquearía el segundo café. Tabla nueva **`idempotency-record`** (dominio propio, principio VI) cuyo
`@@unique([userId, key])` **es el candado**, no una validación: dos peticiones simultáneas hacen el
mismo INSERT y Postgres deja pasar una. Protocolo de dos fases — reservar `IN_FLIGHT` en transacción
propia, después **efecto + `COMPLETED` en UNA sola transacción**. Esa atomicidad es toda la seguridad
del diseño: implica que `IN_FLIGHT` ⟹ el efecto no se confirmó, y de ahí que tomar uno vencido (60 s)
sea seguro por argumento y no por optimismo. Completar DESPUÉS de confirmar el efecto parece
equivalente y no lo es — una caída entre medio deja el efecto aplicado y el intento marcado como no
aplicado, y el reintento duplica. Consecuencia estructural: el **handler** pasa a ser dueño de la
transacción donde hoy no lo es (`saveNew` y `saveTransferPair` la abren adentro del adapter; los 7
comandos de `debt` no abren ninguna), con `*WithTx` nuevos — mismo patrón que
`pay-credit-statement.handler.ts` ya usa con cinco puertos. Se descartó resolverlo con un interceptor
global (como el de logging) porque vive fuera de la transacción del efecto. Se agrega el camino de
corrección de un **aporte a meta de ahorro** (`GET/PATCH/DELETE /savings/entries/:id`; el puerto sólo
tenía `list` y `create`, y el agregado se declaraba inmutable) y las guardas que le faltan a `Debt`
(`settle()` re-estampa `settledAt` en cada llamada; `undoPayment()` des-liquida de más). **Hallazgos
de la auditoría que cambiaron el alcance**: (1) `apiClient.apiFetch` **ya reintenta escrituras hoy** —
ante un 401 renueva la sesión y reenvía la petición original, un camino de duplicación que nadie había
identificado, y que queda protegido gratis porque el header viaja dentro del `init` que se repite; (2)
la **importación quedó fuera de alcance** al verificar que `POST /import/transactions` no tiene ningún
cliente (la ruta web es un placeholder, cero llamadas en `apps/web`) y no aplica deltas de saldo ni
cupo; (3) el **progreso de una meta de ahorro no existe** —ni columna, ni suma, ni contrato, ni UI—
así que FR-013 quedó escrito como regla para cifras futuras y construirlo es spec aparte; (4) el guard
del pago de facturación **no es concurrente** (lee `paidAt` antes de abrir la transacción), así que se
protege igual pese a tener máquina de estados terminal. Límite conocido y aceptado: recargar la página
en medio de un envío pierde la clave y un reenvío duplicará — evitarlo exige persistir borradores.
Sin dependencias nuevas, sin migración (`db:push`). Implementa el **principio VII** por su forma (c) y
cierra la entrada 4 de la deuda de conformidad de `docs/PENDING.md`. **Estado: 015 implementado**
(T001-T078; contrato, dominio `idempotency-record`, refactor `*WithTx` en `transaction`/`debt`/
`savings-entry`, diez endpoints protegidos, cron de purga, corrección de aporte a meta de ahorro
[`GET/PATCH/DELETE /savings/entries/:id`], docs y constitución en v2.1.0).)

Prior plan: specs/014-installment-credit-billing/plan.md
(Facturación de compras en cuotas con tarjeta de crédito. Un plan comprado con tarjeta CREDIT era
un calendario desconectado del dinero: no generaba movimiento de compra, no consumía cupo, y el
bucket `installments` de la facturación era **inalcanzable** (siempre `"0"`). Ahora reproduce al
emisor real: **el cupo se compromete completo el día de la compra** — `create-installment-plan.handler.ts`
crea un movimiento de gasto por `totalPrincipal` con `cardId` e `installmentPlanId`, en la misma
`$transaction` que el plan — y **la facturación cobra una cuota por período**. Ese movimiento de
compra queda **excluido** de `netForStatement`/`netForPeriod` por llevar `installmentPlanId`
(`prisma-transaction-sums.repository.ts`); lo que un período cobra es únicamente lo que el
calendario tenga vencido. Columna nueva **`InstallmentPayment.creditStatementId`** (FK nullable,
`SetNull`) — necesaria porque los períodos se crean perezosamente (`closeIfDue`: sin consumo no hay
período), así que la ventana de fechas tiene agujeros y derivar "facturada" por fecha no garantiza
exactamente-una-vez; con la columna, la selección (`installment-plan/domain/installment-billing.ts`,
función pura) es `dueDate <= closedAt AND creditStatementId IS NULL` — idempotente por construcción.
Tres estados por cuota (`installments.installmentPaymentStatus`): `SCHEDULED → BILLED → PAID`, ambos
saltos manejados por el cierre/pago del período, nunca por el usuario — pagar o deshacer una cuota
suelta de un plan CREDIT se **rechaza en el servidor** (`INSTALLMENT_CARD_IS_CREDIT`), no solo se
oculta en la UI. **Liquidar un período —pago total O parcial— marca pagadas todas sus cuotas**
(`PayCreditStatementHandler` llama `settleForStatementWithTx` en la misma transacción cruzada): el
faltante ya viajó como `carriedOverAmount` al período siguiente y dejarlo además como cuota impaga
sería la misma deuda dos veces — "liquidada" se decide por `paidAt !== null`, nunca por el nombre del
estado (PAID vs PARTIALLY_PAID). `CreditStatement.totalFor(linkedAmount, instalmentAmount = "0")`
gana un tercer sumando; el breakdown de la facturación se compone en `credit-statement` desde DOS
fuentes disjuntas — el puerto de `transaction` (compras) y el de `installment-plan` (cuotas
facturadas, vía `billedInstallmentsForStatement` → `installment-payment`) — nunca en `transaction`,
que ya no sabe nada de cuotas. **El arrastre por faltante ahora vive en dos niveles distintos según
el tipo de plan**: entre facturaciones para un plan CREDIT (el mecanismo de siempre,
`CreditStatement.carriedOverAmount`), entre cuotas para cualquier otro plan
(`InstallmentPayment.carriedOverAmount`, sin cambios) — para un plan CREDIT esta última columna
queda siempre en `"0"`, documentado para que no se busque ahí el faltante. Invariantes nuevas en el
agregado: `applyUpdate` congela `cardId` desde la primera cuota facturada (`INSTALLMENT_PLAN_BILLED`)
y `assertDeletable` rechaza borrar un plan con una cuota en un período **liquidado**
(`INSTALLMENT_PLAN_SETTLED`) — más estrecho que el freeze de edición, porque deshacer un período
apenas PENDING no toca dinero real. `TRANSACTION_LINKED_TO_INSTALLMENT` se amplió: ya no depende solo
del lookup a `installment-payment` (que solo conoce el movimiento de una _cuota pagada_), sino
también de `Transaction.installmentPlanId !== null` directamente — la única forma de proteger el
movimiento de _compra_, que nunca aparece en esa tabla. **Descubierto e implementado en el camino,
fuera del plan original**: (1) una cuenta cuya única actividad es un plan en cuotas nunca facturaba
nada, porque el movimiento de compra deliberadamente no enlaza a ningún período y sin otro
movimiento `findOpenForAccount` siempre daba `null` — `closeIfDue` ahora siembra un período desde el
calendario (`seedPeriodFromSchedule`) cuando no hay uno abierto pero sí cuotas pendientes; (2)
`billingWarning` (`NO_BILLING_DAY`/`CURRENCY_MISMATCH`/`CARD_REMOVED`) se deriva en
`plan-dto.mapper.ts` consultando la cuenta real de la tarjeta — `CARD_REMOVED` usa una heurística
(`cardId === null` pero el plan ya facturó alguna cuota, la única huella que deja el `SetNull` de la
FK al borrar la tarjeta). Prerrequisito estructural resuelto: `installment-plan` no tenía
`*.data.module.ts`; se extrajo para que `credit-statement` dependa de la hoja y el grafo siga
acíclico (`bank-account`, `card-account`, `credit-statement` y `installment-plan` ahora componen
puertos entre sí exactamente como ya hacía `bank-account`). Sin migración: `db:push` + `db:seed` — el
seed reconstruye el plan "Notebook ASUS" con su movimiento de compra, 3 cuotas facturadas y pagadas
(una en parte, con arrastre real a la siguiente), 1 cuota facturada sin pagar y 8 programadas; y
"Refrigerador Mademsa" (con interés) más simple; un tercer plan nuevo con tarjeta DÉBITO
("Aspiradora Robot") muestra el modelo sin cambios: sin movimiento de compra, cada cuota paga con
dinero real de la cuenta. **Estado: 014 implementado** (T001-T078; contrato, dominio, API, web, seed,
docs y constitución en v1.47.0).)
Earlier plan: specs/013-installments-redesign/plan.md
(Vista Cuotas: rediseño funcional y pago real de la cuota. La lista pasa de una tabla aplanada de
cuotas sueltas a **una fila por plan**, con detalle, crear y editar en **panel lateral**
(`SidePanel`/`FormSurface surface="panel"`, ya existentes) en los tres formatos del handoff. El
cambio de fondo no es visual: **pagar una cuota registra un gasto real** en una cuenta —con el
saldo movido en el mismo `$transaction`— y lo que el pago no cubre se **arrastra a la siguiente
cuota impaga** (`InstallmentPayment.carriedOverAmount`, el mismo mecanismo que
`CreditStatement.carriedOverAmount`), sin reescribir jamás el calendario programado. Un plan
comprado con tarjeta CREDIT **no** genera movimiento: esa deuda ya vive en la facturación de su
cuenta de crédito. Cinco columnas nuevas, cero tablas nuevas: `installment-plan` gana `category`
(texto libre, mismo repertorio que los movimientos; el ícono sale del mapa compartido que se
promueve a `shared/`) y `paymentAccountId`; `installment-payment` gana `paidAmount`,
`carriedOverAmount` y `transactionId` (`SetNull`, para que borrar el movimiento no rompa la cuota).
La previsualización del formulario llama a la MISMA `equalPrincipalSchedule` de `@finance/money`
que usa el servidor, que es la única forma honesta de que coincidan. Sin migración: `db push` +
seed. **Estado: 013 implementado** (T001-T082; contrato, dominio, API, web, seed, docs y constitución
en v1.46.0).)
Earlier plan: specs/011-prepaid-account-product/plan.md
(Cuenta prepago como producto independiente. El prepago deja de ser una tarjeta con pote propio
colgada de una cuenta corriente/vista y pasa a ser un tipo de cuenta: `AccountType.PREPAID`, con
número de cuenta, emisor, moneda y saldo propio, que solo admite tarjetas `PREPAID` (una o varias,
todas gastan el mismo saldo) y cuyo saldo nunca baja de cero. `CardAccount` pierde
`prepaidBalance`/`prepaidInitialBalance`; se elimina `POST /accounts/:id/cards/:cardId/load` y su
panel — cargar es un traspaso (spec 010) o un ingreso normal. `CARDABLE_ACCOUNT_TYPES` se reemplaza
por una matriz tipo-cuenta ↔ kind-tarjeta en `@finance/contracts`. Cambiar el tipo de una cuenta
hacia/desde PREPAID queda prohibido. Sin migración de datos: `db push` + seed rehecho.
**Estado: 011 implementado** (T001-T061; contrato, dominio, API, web, seed, docs y constitución
en v1.34.0).)
Earlier plan: specs/010-movement-transfers-attachments/plan.md
(Movimientos: traspasos, comprobantes y paneles rediseñados. Los paneles de detalle y de
crear/editar movimiento pasan al formato del handoff (panel lateral, monto protagonista, filas
etiqueta/valor, acciones al pie) y ganan navegación ‹ › paginada, Duplicar, saldo tras el
movimiento / proyectado y "Guardar y crear otro". Backend nuevo: **traspaso** = dos filas
`Transaction` (`EXPENSE` origen + `INCOME` destino) unidas por una columna nueva `transferGroupId`
— sin tarjeta, sin tocar cupo ni facturación, destino nunca `CREDIT_LINE`, creadas/editadas/
borradas como par en una sola `$transaction`, excluidas de `GET /transactions/summary` vía el
predicado único `EXCLUDE_TRANSFERS`; y **adjuntos** = tabla + dominio nuevos
`transaction-attachment` (dominio 22), archivos en S3 detrás de un `ObjectStoragePort`
(`@aws-sdk/client-s3`, subida multipart por el API, lectura por URL prefirmada, `503
ATTACHMENTS_UNAVAILABLE` mientras no haya credenciales). Fuera de alcance: crear recurrente desde
el formulario, presupuestos por categoría y conversión de moneda.
**Estado: 010 implementado** (T001-T073; traspasos, adjuntos y ambos paneles completos, constitución en v1.29.0).)
Earlier plan: specs/009-ddd-cqrs-architecture/plan.md
(Backend DDD + CQRS migration. apps/api pasa de domain-first plano a 4 capas por dominio
(domain/application/infrastructure/presentation) en los 11 dominios existentes, uno a la vez,
`accounts`/billing primero como referencia. `@nestjs/cqrs` para Command/Query/EventBus (eventos
síncronos por defecto). Aggregates protegen invariantes (State pattern en CreditStatement:
Open/Pending/Paid), Strategy para elegibilidad variable, Template Method para el esqueleto de
handlers, Adapter para repositorios (Prisma detrás de puertos del dominio), Facade en
controladores, Decorator vía interceptors de Nest para cross-cutting concerns. Zod ahora también
valida path params. Tests se mueven de src/ a apps/api/test/{unit,integration,e2e} espejando
src/. Sin cambios de contrato de API pública. Aplicación uniforme en los 11 dominios sin
excepciones (datos bancarios personales). Ver docs/{english,spanish}/ARCHITECTURE.md para el
patrón completo una vez documentado.
**Estado: 009 cerrado** (T001-T058 completos, incluido el Decorator/interceptor global y el gate de
tests). Encima se aplicó, sin spec propia, la regla **una tabla = un dominio**: los 11 dominios se
dividieron en 21 dominios-tabla (+ `import`/`health` sin tabla), un solo adapter por tabla,
constitución en v1.23.0. Ver ARCHITECTURE.md §12a.)
Prior plans: 017 (cursor firmado + storage key opaca), 016 (identificadores unificados), 015 (escrituras idempotentes), 014 (facturación de planes CREDIT), 013 (cuotas: rediseño y pago real), 012 (investment tracking, congelada), 011 (cuenta prepago), 010 (traspasos/adjuntos), 009 (backend DDD+CQRS), 008 (user profile), 007 (accounts/movements redesign), 006 (deudas/installments view), 005 (transactions redesign), 004 (account cards modal), 003 (accounts mgmt), 002 (design system), 001 (monorepo).

<!-- SPECKIT END -->
