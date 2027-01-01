#!/usr/bin/env node
/**
 * Copy the PRODUCTION database into a separate LOCAL database, for testing against real-shaped data.
 *
 *   1. In another terminal, open the tunnel (it stays open while this runs):
 *        AWS_PROFILE=claude bash deploy/aws/db-tunnel.sh          # localhost:15432
 *   2. pnpm db:clone-prod [--target fik_prod_copy] [--keep-text] [--migrate]
 *
 * What it does
 *   - Reads production through the tunnel as `fik_readonly` (SELECT only, every transaction
 *     read-only). Its password comes from PROD_READONLY_PASSWORD or, when unset, from Parameter
 *     Store (/fik/admin/DATABASE_READONLY_PASSWORD) with your AWS CLI session. It is handed to the
 *     container through the environment, never on a command line.
 *   - Runs pg_dump | pg_restore INSIDE the local `fik-db` container: the dump is a pipe, it never
 *     touches your disk. It writes ONLY into a new database of that container (default
 *     `fik_prod_copy`, dropped and recreated); your normal `fik` database is never touched, and the
 *     target can't be anything but that container, so this can't write to production.
 *   - Tables that hold secrets or session data are copied EMPTY (sessions, passkeys, recovery codes,
 *     email/second-factor codes, trusted devices, idempotency keys, cached IPs, support messages,
 *     consents, deletion log, attachments).
 *   - Then scrubs what identifies a person, in ONE transaction; if anything fails the copy is
 *     dropped: names, emails, RUTs, phones, addresses, birth dates, passwords and second factors
 *     (every user gets the password `demo1234` and a made-up valid RUT), account numbers and
 *     aliases, cardholders, counterparties and free text on movements, debts, goals, plans, fixed
 *     expenses and templates. --keep-text keeps the free text (descriptions, titles, notes), which
 *     can still name third parties: only use it when you need the real wording.
 *   - Amounts, dates, categories, currencies and the structure of the data stay as they are, which
 *     is what makes the copy useful.
 *
 * Point the API at the copy:
 *   DATABASE_URL=postgresql://postgres:fik_123_docker_local@localhost:5432/fik_prod_copy
 * (--migrate applies the migrations of YOUR checkout to the copy, for when local code is ahead of
 * production.) Never commit or share the copy: it is derived from real people's data.
 *
 * Requires Docker, the AWS CLI + Session Manager plugin, and the tunnel open.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createConnection } from "node:net";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CONTAINER = "fik-db";
const LOCAL_PASSWORD = "fik_123_docker_local"; // docker-compose.yml: a local, throw-away database
const TUNNEL_PORT = Number(process.env.PROD_TUNNEL_PORT ?? 15432);
const SOURCE_DB = "fik";
const SOURCE_USER = "fik_readonly";
const DEMO_PASSWORD = "demo1234";
const SSM_PARAM = "/fik/admin/DATABASE_READONLY_PASSWORD";
const REGION = process.env.AWS_REGION ?? "sa-west-1";

/** Copied with no rows: secrets, sessions, anything that can sign someone in or locate them. */
const EMPTY_TABLES = [
  "session",
  "mfa-recovery-code",
  "passkey",
  "email-token",
  "mfa-code",
  "trusted-device",
  "idempotency-record",
  "ip-geolocation-cache",
  "support-message",
  "consent-record",
  "account-deletion-log",
  "storage-deletion",
  "transaction-attachment",
];

// ---- arguments ----------------------------------------------------------------------------------
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const TARGET = option("--target", "fik_prod_copy");
const KEEP_TEXT = flag("--keep-text");
const MIGRATE = flag("--migrate");

if (!/^[a-z][a-z0-9_]{0,40}$/.test(TARGET))
  fail(`--target "${TARGET}" no es un nombre válido (minúsculas, números y _).`);
if (TARGET === "fik" || TARGET === "postgres" || TARGET.startsWith("template"))
  fail(`--target "${TARGET}" está reservado: usa otro nombre (por defecto fik_prod_copy).`);

// ---- helpers ------------------------------------------------------------------------------------
function fail(message) {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}
const step = (message) => console.log(`\n▸ ${message}`);

function dockerExec(execArgs, { input, env = {}, capture = false } = {}) {
  const envArgs = Object.keys(env).flatMap((k) => ["-e", k]);
  return execFileSync(
    "docker",
    ["exec", ...(input !== undefined ? ["-i"] : []), ...envArgs, CONTAINER, ...execArgs],
    {
      input,
      env: { ...process.env, ...env },
      stdio: [input !== undefined ? "pipe" : "ignore", capture ? "pipe" : "inherit", "inherit"],
      encoding: "utf8",
    },
  );
}
/** Runs SQL as the local superuser against `db` and returns stdout (tuples only). */
function psql(db, sql, { transaction = false } = {}) {
  return dockerExec(
    [
      "psql",
      "-U",
      "postgres",
      "-d",
      db,
      "-v",
      "ON_ERROR_STOP=1",
      "-X",
      "-q",
      "-At",
      ...(transaction ? ["-1"] : []),
      "-f",
      "-",
    ],
    { input: sql, env: { PGPASSWORD: LOCAL_PASSWORD }, capture: true },
  ).trim();
}
const dropTarget = () => psql("postgres", `DROP DATABASE IF EXISTS "${TARGET}" WITH (FORCE);`);

function portOpen(port) {
  return new Promise((done) => {
    const socket = createConnection({ host: "127.0.0.1", port, timeout: 2000 });
    socket.on("connect", () => (socket.destroy(), done(true)));
    socket.on("error", () => done(false));
    socket.on("timeout", () => (socket.destroy(), done(false)));
  });
}

/** Chilean RUT check digit (módulo 11), body as digits only. */
function rutDv(body) {
  let sum = 0;
  let factor = 2;
  for (const digit of String(body).split("").reverse()) {
    sum += Number(digit) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const dv = 11 - (sum % 11);
  return dv === 11 ? "0" : dv === 10 ? "K" : String(dv);
}

// ---- 0. preconditions ---------------------------------------------------------------------------
step("Comprobando requisitos");
try {
  execFileSync("docker", ["info"], { stdio: "ignore" });
} catch {
  fail("Docker no está disponible o el daemon no está corriendo. Inícialo y reintenta.");
}
try {
  const state = execFileSync("docker", ["inspect", "-f", "{{.State.Running}}", CONTAINER], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
  if (state !== "true") throw new Error("stopped");
} catch {
  fail(`El contenedor ${CONTAINER} no está corriendo. Levántalo con: docker compose up -d db`);
}
if (!(await portOpen(TUNNEL_PORT)))
  fail(
    `No hay túnel en localhost:${TUNNEL_PORT}. En otra terminal, déjalo abierto con:\n    AWS_PROFILE=claude bash deploy/aws/db-tunnel.sh`,
  );

let password = process.env.PROD_READONLY_PASSWORD;
if (!password) {
  const r = spawnSync(
    "aws",
    [
      "ssm",
      "get-parameter",
      "--region",
      REGION,
      "--name",
      SSM_PARAM,
      "--with-decryption",
      "--query",
      "Parameter.Value",
      "--output",
      "text",
    ],
    {
      encoding: "utf8",
      shell: process.platform === "win32",
    },
  );
  if (r.status !== 0 || !r.stdout.trim())
    fail(
      `No pude leer la contraseña de ${SSM_PARAM} (¿sesión de AWS CLI?). Define PROD_READONLY_PASSWORD o haz "aws login".`,
    );
  password = r.stdout.trim();
}

console.log(
  `  Origen : producción (${SOURCE_DB}) vía túnel localhost:${TUNNEL_PORT}, usuario ${SOURCE_USER}, solo lectura`,
);
console.log(
  `  Destino: base local "${TARGET}" en el contenedor ${CONTAINER} (se borra y se vuelve a crear)`,
);
console.log(
  `  Datos personales: ${KEEP_TEXT ? "anonimizados; texto libre CONSERVADO (--keep-text)" : "anonimizados, texto libre incluido"}`,
);

// ---- 1. copy ------------------------------------------------------------------------------------
step(`Creando la base ${TARGET}`);
dropTarget();
psql("postgres", `CREATE DATABASE "${TARGET}";`);

step("Copiando producción (pg_dump | pg_restore dentro del contenedor, sin tocar tu disco)");
const excludes = EMPTY_TABLES.map((t) => `--exclude-table-data='public.${t}'`).join(" ");
const pipeline =
  `PGSSLMODE=require PGPASSWORD="$SRC_PASSWORD" pg_dump -h host.docker.internal -p ${TUNNEL_PORT} -U ${SOURCE_USER} -d ${SOURCE_DB} ` +
  `--format=custom --no-owner --no-privileges ${excludes} ` +
  `| PGPASSWORD="$LOCAL_PASSWORD" pg_restore -h localhost -U postgres -d ${TARGET} --no-owner --no-privileges --exit-on-error`;
try {
  dockerExec(["sh", "-c", `set -o pipefail 2>/dev/null; ${pipeline}`], {
    env: { SRC_PASSWORD: password, LOCAL_PASSWORD },
  });
} catch {
  dropTarget();
  fail(
    "La copia falló y la base de destino se eliminó. ¿El túnel sigue abierto y la contraseña es la de fik_readonly?",
  );
}

// ---- 2. scrub -----------------------------------------------------------------------------------
step("Anonimizando datos personales");
try {
  const require = createRequire(resolve(root, "apps/api/package.json"));
  const bcrypt = require("bcryptjs");
  const hash = bcrypt.hashSync(DEMO_PASSWORD, 10).replace(/'/g, "''");

  const ids = psql(TARGET, `SELECT id FROM "user" ORDER BY "createdAt", id;`)
    .split("\n")
    .filter(Boolean);

  const statements = ids.map((id, i) => {
    const n = i + 1;
    const body = 10_000_000 + n;
    return (
      `UPDATE "user" SET name='Usuario ${n}', email='usuario${n}@example.test', ` +
      `"identifierValue"='${body}${rutDv(body)}', "identifierType"=CASE WHEN "identifierType" IS NULL THEN NULL ELSE 'RUT'::\"IdentifierType\" END ` +
      `WHERE id='${id}';`
    );
  });

  const textScrub = KEEP_TEXT
    ? ""
    : `
UPDATE "transaction" SET description = CASE WHEN description IS NULL THEN NULL ELSE 'Movimiento' END,
  observation = NULL, emisor = NULL, receptor = NULL, lugar = NULL;
UPDATE "debt" SET counterparty = 'Persona ' || substr(md5(id), 1, 4), title = CASE WHEN title IS NULL THEN NULL ELSE 'Deuda' END, notes = NULL;
UPDATE "savings-goal" SET title = 'Meta ' || substr(md5(id), 1, 4), notes = NULL;
UPDATE "installment-plan" SET title = 'Plan ' || substr(md5(id), 1, 4), notes = NULL;
UPDATE "recurring-expense" SET label = 'Gasto fijo ' || substr(md5(id), 1, 4), notes = NULL;
UPDATE "movement-template" SET description = CASE WHEN description IS NULL THEN NULL ELSE 'Movimiento' END,
  observation = NULL, emisor = NULL, receptor = NULL, lugar = NULL;
UPDATE "transaction-field-value" SET "textValue" = CASE WHEN "textValue" IS NULL THEN NULL ELSE 'texto' END;
UPDATE "transaction-field-value" SET "coverPreviousValue" = NULL;
UPDATE "savings-entry" SET title = CASE WHEN title IS NULL THEN NULL ELSE 'Aporte' END, note = NULL;
UPDATE "movement-template" SET name = 'Plantilla ' || substr(md5(id), 1, 6),
  "nameKey" = 'plantilla ' || substr(md5(id), 1, 6), "customFieldValues" = '{}'::jsonb;
UPDATE "custom-field" SET name = 'Columna ' || substr(md5(id), 1, 6),
  "nameKey" = 'columna ' || substr(md5(id), 1, 6),
  options = COALESCE((SELECT jsonb_agg(jsonb_set(o, '{label}', to_jsonb('Opción ' || ord)) ORDER BY ord)
    FROM jsonb_array_elements(options::jsonb) WITH ORDINALITY AS t(o, ord)), '[]'::jsonb),
  "defaultValue" = CASE WHEN type = 'TEXT' THEN NULL ELSE "defaultValue" END;
UPDATE "bank-account" SET name = COALESCE(NULLIF(institution, ''), 'Cuenta') || ' ' || substr(md5(id), 1, 4);
UPDATE "card-account" SET name = 'Tarjeta ' || substr(md5(id), 1, 4);
`;

  const sql = `
${statements.join("\n")}
UPDATE "user" SET
  image = NULL, phone = NULL, "addressStreet" = NULL, "addressCity" = NULL, "addressRegion" = NULL,
  "addressPostalCode" = NULL, "birthDate" = CASE WHEN "birthDate" IS NULL THEN NULL ELSE DATE '1990-01-01' END,
  "passwordHash" = '${hash}',
  "mfaEnabled" = false, "mfaSecretEncrypted" = NULL, "mfaMethod" = NULL, "mfaPendingMethod" = NULL,
  "mfaPendingSessionId" = NULL, "mfaPendingAt" = NULL, "mfaFailedAttempts" = 0, "mfaLockedUntil" = NULL,
  "mfaLastTotpStep" = NULL, "loginFailedAttempts" = 0, "loginLockedUntil" = NULL;
UPDATE "user-email" ue SET address = CASE WHEN ue.status = 'PRIMARY' THEN u.email
  ELSE 'anterior' || substr(md5(ue.id), 1, 8) || '@example.test' END
  FROM "user" u WHERE u.id = ue."userId";
UPDATE "bank-account" SET "accountNumber" = CASE WHEN "accountNumber" IS NULL THEN NULL
  ELSE lpad((abs(hashtext(id)) % 1000000000)::text, 9, '0') END, "accountAlias" = NULL;
UPDATE "card-account" SET "cardholderName" = CASE WHEN "cardholderName" IS NULL THEN NULL ELSE 'Titular adicional' END;
${textScrub}
`;
  psql(TARGET, sql, { transaction: true });

  // Safety net: no real-looking address may survive.
  const leftovers = psql(
    TARGET,
    `SELECT (SELECT count(*) FROM "user" WHERE email IS NOT NULL AND email NOT LIKE '%@example.test')
          + (SELECT count(*) FROM "user-email" WHERE address NOT LIKE '%@example.test')
          + (SELECT count(*) FROM "user" WHERE phone IS NOT NULL);`,
  );
  const textLeft = KEEP_TEXT
    ? "0"
    : psql(
        TARGET,
        `SELECT (SELECT count(*) FROM "transaction" WHERE description IS NOT NULL AND description <> 'Movimiento' OR observation IS NOT NULL OR emisor IS NOT NULL OR receptor IS NOT NULL OR lugar IS NOT NULL)
              + (SELECT count(*) FROM "debt" WHERE notes IS NOT NULL OR counterparty NOT LIKE 'Persona %')
              + (SELECT count(*) FROM "savings-entry" WHERE note IS NOT NULL)
              + (SELECT count(*) FROM "movement-template" WHERE name NOT LIKE 'Plantilla %' OR "customFieldValues"::text <> '{}')
              + (SELECT count(*) FROM "custom-field" WHERE name NOT LIKE 'Columna %')
              + (SELECT count(*) FROM "card-account" WHERE name NOT LIKE 'Tarjeta %');`,
      );
  if (textLeft !== "0") throw new Error(`quedaron ${textLeft} textos libres sin anonimizar`);
  if (leftovers !== "0") throw new Error(`quedaron ${leftovers} datos personales sin anonimizar`);

  console.log(`  ✓ ${ids.length} usuarios anonimizados.`);
  console.log(
    `  Acceso a la copia: RUT ${10_000_001}${rutDv(10_000_001)} (y siguientes), contraseña "${DEMO_PASSWORD}".`,
  );
} catch (err) {
  dropTarget();
  fail(
    `La anonimización falló, así que la copia se eliminó (no quedó nada sin anonimizar): ${err.message}`,
  );
}

// ---- 3. migrations ------------------------------------------------------------------------------
const url = `postgresql://postgres:${LOCAL_PASSWORD}@localhost:5432/${TARGET}`;
if (MIGRATE) {
  step("Aplicando las migraciones de tu checkout a la copia");
  const r = spawnSync("pnpm", ["--filter", "@finance/api", "exec", "prisma", "migrate", "deploy"], {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, DATABASE_URL: url, DIRECT_DATABASE_URL: "" },
  });
  if (r.status !== 0)
    console.warn("  ⚠ migrate deploy falló: la copia quedó, pero sin las migraciones nuevas.");
}

console.log(`
✓ Listo. Copia local en la base "${TARGET}".

  Para usarla, arranca la API con:
    DATABASE_URL=${url}
  (PowerShell:  $env:DATABASE_URL="${url}"; pnpm --filter @finance/api dev)
${MIGRATE ? "" : "  Si tu código local va por delante de producción: vuelve a correr con --migrate.\n"}
  No la compartas ni la subas: deriva de datos reales. Para borrarla:
    docker exec ${CONTAINER} psql -U postgres -c 'DROP DATABASE ${TARGET} WITH (FORCE)'
`);
