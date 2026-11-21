// Spec 043 — `pnpm help:shots`: takes every screenshot of the usage guide from the app running on
// this machine, in four variants (desktop/phone × light/dark), as WebP, and writes their sizes to
// shots/manifest.json.
//
// Needs, on this machine only:
//   - the API and the web app running (`pnpm dev`) against a database with the demo data
//     (`pnpm db:seed`): every screenshot shows the demo account, never real data;
//   - Chromium for Playwright, installed once with
//       pnpm --filter @finance/help exec playwright install chromium
//
// Usage: `pnpm help:shots` (all) or `pnpm help:shots accounts debts` (only those sections).
// Refuses any app or API address that isn't localhost: it never runs against production.
// Env: HELP_SHOTS_URL (default http://localhost:5173), HELP_SHOTS_API (http://localhost:3001),
// HELP_SHOTS_RUT / HELP_SHOTS_PASSWORD (the demo account's).

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import sharp from "sharp";

import config from "../shots.config.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = process.env.HELP_SHOTS_URL ?? "http://localhost:5173";
const API = process.env.HELP_SHOTS_API ?? "http://localhost:3001";
const RUT = process.env.HELP_SHOTS_RUT ?? "123456785";
const PASSWORD = process.env.HELP_SHOTS_PASSWORD ?? "demo1234";
const READY_TIMEOUT = 15_000;
const THEME_KEY = "finance.theme";

const VIEWPORTS = {
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false },
  phone: {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
};
const THEMES = ["light", "dark"];

function assertLocal(url, name) {
  const host = new URL(url).hostname;
  if (host !== "localhost" && host !== "127.0.0.1") {
    console.error(
      `${name} must be localhost or 127.0.0.1 (got ${url}). Screenshots never use real data.`,
    );
    process.exit(1);
  }
}
assertLocal(APP, "HELP_SHOTS_URL");
assertLocal(API, "HELP_SHOTS_API");

const only = process.argv.slice(2);
const shots = config.shots.filter((s) => only.length === 0 || only.includes(s.id.split("/")[0]));
if (shots.length === 0) {
  console.error(`No screenshot matches ${only.join(", ")}.`);
  process.exit(1);
}

const manifestPath = join(ROOT, "shots/manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

async function signIn(context) {
  const res = await context.request.post(`${API}/api/v1/auth/login`, {
    data: { identifierValue: RUT, password: PASSWORD },
  });
  if (!res.ok()) throw new Error(`Login failed (${res.status()}): is the demo data seeded?`);
}

async function preferences(context, body) {
  const res = await context.request.patch(`${API}/api/v1/auth/me/preferences`, { data: body });
  if (!res.ok()) throw new Error(`PATCH preferences failed (${res.status()})`);
}

async function capture(page, shot, variant) {
  const phone = variant.startsWith("phone");
  const plan = phone && shot.phone ? { ...shot, ...shot.phone } : shot;
  await page.goto(`${APP}${plan.path}`, { waitUntil: "domcontentloaded" });
  try {
    await page.locator(plan.ready).first().waitFor({ state: "visible", timeout: READY_TIMEOUT });
    if (plan.steps) await plan.steps(page, { phone });
    if (plan.after) {
      await page.locator(plan.after).first().waitFor({ state: "visible", timeout: READY_TIMEOUT });
    }
    await page.waitForLoadState("networkidle", { timeout: READY_TIMEOUT }).catch(() => undefined);
  } catch (error) {
    throw new Error(`Screenshot "${shot.id}" (${variant}): ${error.message.split("\n")[0]}`);
  }
  // Skeletons and fonts settle; motion is already reduced.
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const target = plan.clip ? page.locator(plan.clip).first() : page;
  const png = await target.screenshot({ animations: "disabled", caret: "hide" });
  const file = join(ROOT, "shots", shot.id, `${variant}.webp`);
  mkdirSync(dirname(file), { recursive: true });
  const { width, height } = await sharp(png).webp({ quality: 80, effort: 6 }).toFile(file);
  return { width, height };
}

const browser = await chromium.launch();
let originalTheme = null;
try {
  for (const theme of THEMES) {
    for (const [device, options] of Object.entries(VIEWPORTS)) {
      const variant = `${device}-${theme}`;
      const context = await browser.newContext({
        ...options,
        reducedMotion: "reduce",
        colorScheme: theme,
        locale: "es-CL",
        timezoneId: "America/Santiago",
      });
      await signIn(context);
      if (originalTheme === null) {
        const me = await context.request.get(`${API}/api/v1/auth/me`);
        originalTheme = (await me.json()).theme ?? "dark";
      }
      await preferences(context, { theme, hideBalances: false });
      await context.addInitScript(
        ([key, value]) => globalThis.localStorage.setItem(key, value),
        [THEME_KEY, theme],
      );
      const page = await context.newPage();
      await page.clock.setFixedTime(new Date(config.fixedTime));
      for (const shot of shots) {
        const size = await capture(page, shot, variant);
        manifest[shot.id] ??= {};
        if (theme === "light") manifest[shot.id][device] = size;
        console.log(`✓ ${shot.id} · ${variant} (${size.width}×${size.height})`);
      }
      if (theme === THEMES[THEMES.length - 1] && device === "phone") {
        await preferences(context, { theme: originalTheme });
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}

// Stable order and Prettier's formatting, so a re-run with nothing new leaves no diff.
const sorted = Object.fromEntries(
  Object.keys(manifest)
    .sort()
    .map((id) => [
      id,
      {
        desktop: { width: manifest[id].desktop.width, height: manifest[id].desktop.height },
        phone: { width: manifest[id].phone.width, height: manifest[id].phone.height },
      },
    ]),
);
writeFileSync(manifestPath, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(`Wrote ${shots.length} screenshots × 4 and shots/manifest.json.`);
