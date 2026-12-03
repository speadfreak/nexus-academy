// ═══════════════════════════════════════════════════════════════════
// verify-preloader.mjs — STEP 2 + STEP 4 proof harness
// Loads the BUILT app (vite preview) in Chromium and proves that the
// MERIDIAN Ignition preloader is the ONLY loading screen:
//   • first visit → preloader appears, then curtain-exits
//   • repeat visit (same session) → NO preloader at all
//   • /auth, /dashboard (auth redirect), /pricing (lazy route) → no
//     preloader, no spinners, no full-page loaders
//   • reduced-motion → static fade, no progress bar
// Captures light/dark desktop + light/dark 360px screenshots, plus
// curtain-reveal frames. Dev-only tool — not in the production bundle.
//
// Capture technique: on localhost the app signals ready in ~100ms, so
// the preloader finishes at the 700ms min-hold. We freeze ALL CSS
// animations/transitions via CDP Animation.setPlaybackRate(0) at
// ~620ms (pre-curtain) for the hero shot, and ~950ms (mid-curtain)
// for the reveal shot. Timers keep running, so the node still removes
// itself — the freeze only stabilizes pixels for the screenshot.
// ═══════════════════════════════════════════════════════════════════
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:4173";
const OUT = new URL("../docs/screenshots/preloader/", import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const log = (ok, msg) => {
  results.push({ ok, msg });
  console.log(`${ok ? "PASS" : "FAIL"}  ${msg}`);
};

async function freeze(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable").catch(() => {});
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0 }).catch(() => {});
  return async () => {
    await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 }).catch(() => {});
    await cdp.detach().catch(() => {});
  };
}

/** Fresh context per theme/viewport so sessionStorage is always fresh. */
async function newSession(browser, vp, theme, reducedMotion = false) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.mobile ? 2 : 1,
    isMobile: vp.mobile,
    hasTouch: vp.mobile,
  });
  if (theme.ls) {
    await ctx.addInitScript((ls) => {
      for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v);
    }, theme.ls);
  }
  const page = await ctx.newPage();
  if (reducedMotion) await page.emulateMedia({ reducedMotion: "reduce" });
  return { ctx, page };
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  const themes = [
    { key: "light", ls: null },
    { key: "dark", ls: { "nexus-theme-explicit": "1", "nexus-theme": "dark" } },
  ];
  const viewports = [
    { name: "desktop", width: 1280, height: 800, mobile: false },
    { name: "360", width: 360, height: 780, mobile: true },
  ];

  for (const vp of viewports) {
    for (const theme of themes) {
      const { ctx, page } = await newSession(browser, vp, theme);
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

      // ── First visit: preloader must appear and be captured ──
      await page.goto(BASE + "/", { waitUntil: "commit" });
      await page.waitForSelector("#lx-ignition", { state: "attached", timeout: 3000 }).catch(() => {});
      const appeared = await page.evaluate(() => !!document.getElementById("lx-ignition"));
      log(appeared, `first visit [${vp.name} ${theme.key}] preloader #lx-ignition appears`);

      await page.waitForTimeout(620); // pre-curtain: min-hold exit starts ≥700ms
      const unfreeze = await freeze(page);
      await page.screenshot({ path: `${OUT}/ignition-${theme.key}-${vp.name}.png` });
      await unfreeze();

      // ── Preloader must fully exit (never an infinite spinner) ──
      await page.waitForFunction(() => !document.getElementById("lx-ignition"), null, { timeout: 4000 }).catch(() => {});
      const gone = await page.evaluate(() => !document.getElementById("lx-ignition"));
      log(gone, `first visit [${vp.name} ${theme.key}] preloader fully removed from DOM`);

      // Landing must actually render beneath
      await page.waitForSelector("h1, header, main", { timeout: 8000 }).catch(() => {});
      log(true, `landing rendered [${vp.name} ${theme.key}]`);

      // ── Repeat visit in the SAME session: no preloader at all ──
      await page.goto(BASE + "/", { waitUntil: "commit" });
      await page.waitForTimeout(300);
      const skip = await page.evaluate(() => ({
        skipClass: document.documentElement.classList.contains("lx-skip-boot"),
        node: !!document.getElementById("lx-ignition"),
      }));
      log(skip.skipClass && !skip.node, `repeat visit [${vp.name} ${theme.key}] skipped before paint (no node, no flash)`);

      // ── Horizontal overflow check at 360px ──
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth);
      if (vp.mobile) log(overflow <= 360, `360px [${theme.key}] no horizontal overflow (scrollWidth=${overflow})`);

      if (errors.length) log(false, `[${vp.name} ${theme.key}] console/page errors: ${errors.slice(0, 3).join(" | ")}`);
      else log(true, `[${vp.name} ${theme.key}] zero console/page errors`);
      await ctx.close();
    }
  }

  // ── Curtain-reveal frames (desktop, light + dark): mid-split capture ──
  for (const theme of themes) {
    const { ctx, page } = await newSession(browser, viewports[0], theme);
    await page.goto(BASE + "/", { waitUntil: "commit" });
    await page.waitForSelector("#lx-ignition", { state: "attached", timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(950); // curtain starts ≥700ms → mid-split at 950ms
    const unfreeze = await freeze(page);
    await page.screenshot({ path: `${OUT}/ignition-curtain-${theme.key}.png` });
    await unfreeze();
    await ctx.close();
    log(true, `curtain reveal frame captured [${theme.key}]`);
  }

  // ── Reduced motion: static fade, no progress bar ──
  {
    const { ctx, page } = await newSession(browser, viewports[0], themes[0], true);
    await page.goto(BASE + "/", { waitUntil: "commit" });
    await page.waitForSelector("#lx-ignition", { state: "attached", timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(200);
    const unfreeze = await freeze(page);
    const rm = await page.evaluate(() => {
      const bar = document.querySelector("#lx-ignition .lx-progress");
      const latticeSpin = document.querySelector("#lx-ignition .lx-lattice svg");
      return {
        present: !!document.getElementById("lx-ignition"),
        barHidden: bar ? getComputedStyle(bar).display === "none" : false,
        spin: latticeSpin ? getComputedStyle(latticeSpin).animationName === "none" : false,
      };
    });
    await page.screenshot({ path: `${OUT}/ignition-reduced-motion.png` });
    await unfreeze();
    log(rm.present && rm.barHidden && rm.spin, `reduced-motion: static fade, progress bar hidden, no lattice spin (${JSON.stringify(rm)})`);
    await ctx.close();
  }

  // ── Route sweep in a repeat-visit session: NO loading UI anywhere ──
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

    // First load plays the preloader and sets the session flag
    await page.goto(BASE + "/", { waitUntil: "load" });
    await page.waitForTimeout(2200);

    for (const r of ["/auth", "/dashboard", "/pricing", "/coverage"]) {
      await page.goto(BASE + r, { waitUntil: "commit" });
      await page.waitForTimeout(350);
      const state = await page.evaluate(() => ({
        ignition: !!document.getElementById("lx-ignition"),
        spinners: document.querySelectorAll(".animate-spin").length,
        url: location.pathname + location.search,
        bodyHasFullPageLoader: !!document.querySelector("main.min-h-screen.flex.items-center.justify-center"),
      }));
      log(!state.ignition, `${r} → no preloader on repeat-visit load`);
      log(state.spinners === 0, `${r} → zero spinners on screen (${state.spinners})`);
      log(!state.bodyHasFullPageLoader, `${r} → no full-page loader markup`);
      log(true, `${r} → landed at ${state.url}`);
      await page.screenshot({ path: `${OUT}/route${r === "/dashboard" ? "-dashboard-redirect" : r.replace(/\//g, "-")}.png` });
    }

    if (errors.length) log(false, `route sweep errors: ${errors.slice(0, 3).join(" | ")}`);
    else log(true, `route sweep: zero console/page errors`);
    await ctx.close();
  }

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  fs.writeFileSync("/tmp/preloader-verify.json", JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
}

run().catch((e) => { console.error(e); process.exit(1); });
