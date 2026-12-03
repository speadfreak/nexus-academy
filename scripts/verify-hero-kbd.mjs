import { chromium } from "@playwright/test";
const browser = await chromium.launch({ executablePath: "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://localhost:5199/", { waitUntil: "networkidle" });
await page.waitForTimeout(3000);
const results = {};
await page.focus('a[href="#companion"]');
await page.waitForTimeout(300);
// ArrowDown → focus inside panel
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(500);
results.focusInPanelLink = await page.evaluate(() => {
  const el = document.activeElement;
  return el?.closest("#mega-panel-features") ? (el.textContent || "").slice(0, 40) : "NOT IN PANEL";
});
// Escape closes panel
await page.keyboard.press("Escape");
await page.waitForTimeout(600);
results.panelGoneAfterEsc = await page.evaluate(() => document.getElementById("mega-panel-features") === null);
results.expandedAfterEsc = await page.getAttribute('a[href="#companion"]', "aria-expanded");
// Mobile menu Escape
await page.setViewportSize({ width: 360, height: 740 });
await page.waitForTimeout(400);
await page.locator('button[aria-haspopup="dialog"]').focus();
await page.keyboard.press("Enter");
await page.waitForTimeout(600);
results.menuOpen = await page.evaluate(() => document.querySelector('[role="dialog"]') !== null);
await page.keyboard.press("Escape");
await page.waitForTimeout(800);
results.menuGoneAfterEsc = await page.evaluate(() => document.querySelector('[role="dialog"]') === null);
console.log(JSON.stringify(results, null, 1));
await browser.close();
