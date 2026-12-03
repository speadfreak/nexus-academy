// Dev-only verification harness (not part of the app build):
// forces hover:hover + pointer:fine media via CDP so we can visually
// verify the Lenis-scoped smooth scroll, the pointer spotlight and the
// scene tilt — none of which activate in the default headless media state.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL || "http://localhost:5199";
const OUT = process.env.OUT_DIR || "/tmp/shots";

const browser = await chromium.launch({
  executablePath:
    "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome",
  args: ["--no-sandbox", "--disable-gpu"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: "no-preference",
});
const page = await context.newPage();

// Force the media features that desktop pointers imply.
const cdp = await context.newCDPSession(page);
await cdp.send("Emulation.setEmulatedMedia", {
  features: [
    { name: "hover", value: "hover" },
    { name: "pointer", value: "fine" },
  ],
});

await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(4000); // boot gate + entrance

const state = {
  hoverFine: await page.evaluate(() =>
    window.matchMedia("(hover: hover) and (pointer: fine)").matches,
  ),
  lenisActive: await page.evaluate(() =>
    document.documentElement.classList.contains("lenis-active"),
  ),
};
console.log("AT TOP:", JSON.stringify(state));

// Move the mouse around to trigger spotlight + tilt, then capture.
await page.mouse.move(200, 200);
await page.waitForTimeout(600);
await page.mouse.move(1300, 700, { steps: 12 });
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/hero-spotlight.png` });

// Check the spotlight element is visible and transformed.
const spotlight = await page.evaluate(() => {
  const el = document.querySelector(".hero-spotlight");
  if (!el) return null;
  const cs = getComputedStyle(el);
  return { opacity: cs.opacity, transform: cs.transform.slice(0, 40) };
});
console.log("SPOTLIGHT:", JSON.stringify(spotlight));

// Lenis smooth-scroll check: dispatch a wheel burst and confirm the
// page keeps gliding AFTER the wheel events stop (the lerp tail).
const before = await page.evaluate(() => window.scrollY);
await page.mouse.wheel(0, 600);
await page.waitForTimeout(120);
await page.mouse.wheel(0, 600);
await page.waitForTimeout(120);
const during = await page.evaluate(() => window.scrollY);
await page.waitForTimeout(450); // wheel has STOPPED here; lerp tail continues
const after = await page.evaluate(() => window.scrollY);
console.log(
  "WHEEL:",
  JSON.stringify({ before, during, after, glide: after > during + 5 }),
);
await page.screenshot({ path: `${OUT}/hero-scroll-mid.png` });

// Scroll past the hero — Lenis must destroy itself (native scroll).
await page.mouse.wheel(0, 20000);
await page.waitForTimeout(1500);
const past = await page.evaluate(() => ({
  y: window.scrollY,
  lenisActive: document.documentElement.classList.contains("lenis-active"),
}));
console.log("PAST HERO:", JSON.stringify(past));

// Anchor interception while Lenis is active: go back to top, click "How it works".
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(3500);
await page.click('a[href="#how"]');
await page.waitForTimeout(1600);
const anchor = await page.evaluate(() => ({
  y: window.scrollY,
  howTop: document.getElementById("how").getBoundingClientRect().top,
}));
console.log("ANCHOR #how:", JSON.stringify(anchor));

await browser.close();
console.log("DONE");
