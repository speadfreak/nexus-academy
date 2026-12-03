// ROUND 2 SCREENSHOT PIPELINE (dev-only tooling).
//
// Boots the rebuild-harness Vite server and captures every registered page
// in 4 modes (light desktop, dark desktop, light 360px mobile, dark 360px
// mobile), plus optional ?state=empty|loading variants. Records console
// errors, page errors and horizontal overflow per capture.
//
// Usage:
//   node scripts/round2-screens.mjs --wave=1 --pages=dashboard,library
//   node scripts/round2-screens.mjs --wave=2 --pages=tutor --states=default,empty
//   node scripts/round2-screens.mjs --list
//
// Output: docs/screenshots/wave<N>/<page>-<mode>.png + console log table.

import { spawn, execSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

// Parse CLI args FIRST (they were previously read below their own
// declaration — a TDZ ReferenceError that crashed the script on boot).
const args = Object.fromEntries(
  process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => {
    const m = a.slice(2).split("=");
    return [m[0], m.length > 1 ? m[1] : true];
  }),
);

const PORT = Number(args.port ?? 5200);
const BASE = `http://127.0.0.1:${PORT}`;
const waveDirArg = args.wave ?? "misc";

// ── registry discovery: read keys straight from the TS registry fragments ──
// (simple textual scan — the harness is the runtime source of truth, but the
// script must be able to enumerate pages without booting TS)
import { readFileSync, readdirSync } from "node:fs";
function listRegistryKeys() {
  const dir = path.join(ROOT, "src/dev/rebuild-harness/registry");
  const keys = [];
  for (const f of readdirSync(dir)) {
    if (!f.startsWith("wave") || !f.endsWith(".ts")) continue;
    const text = readFileSync(path.join(dir, f), "utf8");
    for (const m of text.matchAll(/^\s*"([a-z0-9-]+)"\s*:/gm)) keys.push(m[1]);
  }
  return keys;
}

const allKeys = listRegistryKeys();
if (args.list) {
  console.log("Registered harness pages:", allKeys.join(", "));
  process.exit(0);
}

const wave = waveDirArg;
const pages = args.pages ? String(args.pages).split(",") : allKeys;
const states = args.states ? String(args.states).split(",") : ["default"];

const modes = [
  { name: "light-desktop", theme: "light", viewport: { width: 1440, height: 900 }, mobile: false },
  { name: "dark-desktop", theme: "dark", viewport: { width: 1440, height: 900 }, mobile: false },
  { name: "light-mobile", theme: "light", viewport: { width: 360, height: 800 }, mobile: true },
  { name: "dark-mobile", theme: "dark", viewport: { width: 360, height: 800 }, mobile: true },
];

function killPort() {
  try {
    const pids = execSync(`lsof -ti :${PORT} 2>/dev/null || true`, { cwd: ROOT })
      .toString()
      .trim();
    if (pids) execSync(`kill -9 ${pids.split("\n").join(" ")} 2>/dev/null || true`);
  } catch {
    /* ignore */
  }
}

function bootVite() {
  // Kill any stale server from a previous run (SIGTERM leaves children on
  // some environments).
  killPort();
  const proc = spawn(
    "npx",
    ["vite", "--config", "vite.config.rebuild-harness.ts", "--port", String(PORT), "--strictPort"],
    { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] },
  );
  let out = "";
  const ready = new Promise((resolve, reject) => {
    const onData = (d) => {
      out += d.toString();
      if (out.includes("Local:")) resolve();
    };
    proc.stdout.on("data", onData);
    proc.stderr.on("data", onData);
    proc.on("exit", (code) => reject(new Error(`vite exited early (${code}):\n${out}`)));
    setTimeout(() => reject(new Error(`vite did not report ready in 120s:\n${out}`)), 120_000);
  });
  return { proc, ready };
}

const { proc, ready } = bootVite();
let exitCode = 0;
try {
  await ready;
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  // Accept both --wave=1 and --wave=wave1 (the doubled "wavewave1" directory
  // was a silent path bug — screenshots landed in an untracked folder).
  const waveDir = wave.startsWith("wave") ? wave : `wave${wave}`;
  const outDir = path.join(ROOT, "docs/screenshots", waveDir);
  mkdirSync(outDir, { recursive: true });

  const report = [];

  for (const key of pages) {
    for (const state of states) {
      for (const mode of modes) {
        const suffix = state === "default" ? "" : `-${state}`;
        const context = await browser.newContext({
          viewport: mode.viewport,
          isMobile: mode.mobile,
          hasTouch: mode.mobile,
          deviceScaleFactor: mode.mobile ? 2 : 1,
        });
        // Block anything that could leave the sandbox EXCEPT Google Fonts.
        // fixture.local/sample.pdf is fulfilled locally with the real
        // fixture PDF so the Reader page can screenshot its loaded state.
        await context.route("**/*", (route) => {
          const url = route.request().url();
          if (url === "https://fixture.local/sample.pdf") {
            return route.fulfill({
              body: readFileSync(path.join(ROOT, "scripts/assets/sample.pdf")),
              contentType: "application/pdf",
            });
          }
          if (
            url.startsWith(BASE) ||
            url.startsWith("data:") ||
            url.startsWith("blob:") ||
            url.startsWith("https://fonts.googleapis.com") ||
            url.startsWith("https://fonts.gstatic.com")
          ) {
            return route.continue();
          }
          return route.abort();
        });
        const page = await context.newPage();
        const consoleErrors = [];
        page.on("console", (msg) => {
          if (msg.type() === "error") consoleErrors.push(msg.text().slice(0, 300));
        });
        page.on("pageerror", (err) => consoleErrors.push(`PAGEERROR: ${String(err).slice(0, 300)}`));

        const url = `${BASE}/rebuild-harness.html?page=${key}&theme=${mode.theme}&state=${state}`;
        try {
          await page.goto(url, { waitUntil: "load", timeout: 60_000 });
          // Let reveal animations (700ms) and lazy chunks settle.
          await page.waitForTimeout(2200);
          const overflow = await page.evaluate(() => {
            const el = document.documentElement;
            const overX = el.scrollWidth - el.clientWidth;
            const bodyOverX = document.body ? document.body.scrollWidth - document.body.clientWidth : 0;
            return { overX, bodyOverX };
          });
          const file = path.join(outDir, `${key}${suffix}-${mode.name}.png`);
          await page.screenshot({ path: file, fullPage: true });
          report.push({ key, state, mode: mode.name, overflow: overflow.overX, bodyOverflow: overflow.bodyOverX, consoleErrors, file });
          if (consoleErrors.length || overflow.overX > 1 || overflow.bodyOverX > 1) exitCode = 2;
        } catch (err) {
          report.push({ key, state, mode: mode.name, error: String(err).slice(0, 300), consoleErrors });
          exitCode = 2;
        }
        await context.close();
      }
    }
  }
  await browser.close();

  console.log("\n══ SCREENSHOT REPORT ══");
  for (const r of report) {
    const flag = r.error ? "ERROR" : r.consoleErrors.length ? "CONSOLE" : r.overflow > 1 || r.bodyOverflow > 1 ? "OVERFLOW-X" : "ok";
    console.log(
      `[${flag}] ${r.key}${r.state !== "default" ? ` (${r.state})` : ""} — ${r.mode}` +
        (r.overflow > 1 ? ` | scrollX overflow: ${r.overflow}px` : "") +
        (r.error ? ` | ${r.error}` : "") +
        (r.consoleErrors.length ? ` | ${r.consoleErrors.join(" || ")}` : ""),
    );
  }
} finally {
  try {
    proc.kill("SIGKILL");
  } catch {
    /* already dead */
  }
  killPort();
}
process.exit(exitCode);
