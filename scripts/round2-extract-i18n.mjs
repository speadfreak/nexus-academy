// ROUND 2 — extract all new t("ns:key", { defaultValue: "..." }) keys from
// the rebuilt pages into the canonical en/*.json files (additive only).
// Also emits a report of extracted keys for the am/om/ti translation pass.
// Dev-only script: node scripts/round2-extract-i18n.mjs

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

// All files that belong to the rebuild (new features + restyled legacy).
const files = execSync(
  `rg -l 'defaultValue' src/features src/pages/Coverage.tsx src/pages/NotFound.tsx src/pages/PartnerStats.tsx src/pages/TermsOfService.tsx src/pages/PrivacyPolicy.tsx src/pages/marketing src/pages/AffiliateRedirect.tsx 2>/dev/null || true`,
  { cwd: ROOT, encoding: "utf8" },
)
  .split("\n")
  .filter(Boolean);

// t("ns:key", { defaultValue: "..." }) — namespaced calls.
const CALL_RE = /\bt\(\s*["'`]([a-zA-Z0-9_-]+):([a-zA-Z0-9_.]+)["'`]\s*,\s*\{\s*defaultValue:\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
// t("key", { defaultValue: "..." }) — resolved against the file's default
// namespace from useTranslation("ns") / useTranslation(["ns", ...]).
const PLAIN_RE = /\bt\(\s*["'`]([a-zA-Z0-9_.]+)["'`]\s*,\s*\{\s*defaultValue:\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
const NS_RE = /useTranslation\(\s*(?:\[\s*"([a-zA-Z0-9_-]+)"|"([a-zA-Z0-9_-]+)")/;

const extracted = new Map(); // ns -> Map(key -> default)
let count = 0;
function addKey(ns, key, def) {
  if (!extracted.has(ns)) extracted.set(ns, new Map());
  if (!extracted.get(ns).has(key)) {
    extracted.get(ns).set(key, def);
    count++;
  }
}
for (const rel of files) {
  const abs = path.join(ROOT, rel);
  const text = readFileSync(abs, "utf8");
  for (const m of text.matchAll(CALL_RE)) {
    const [, ns, key] = m;
    let def;
    try {
      def = JSON.parse(m[3]);
    } catch {
      def = m[3].slice(1, -1);
    }
    addKey(ns, key, def);
  }
  // Plain keys → the file's declared default namespace.
  const nsM = text.match(NS_RE);
  const defNs = nsM ? (nsM[1] ?? nsM[2]) : null;
  if (defNs) {
    for (const m of text.matchAll(PLAIN_RE)) {
      const [, key] = m;
      let def;
      try {
        def = JSON.parse(m[2]);
      } catch {
        def = m[2].slice(1, -1);
      }
      addKey(defNs, key, def);
    }
  }
}

// Interpolation defaults keep {{var}} placeholders; also normalize \n.
function setDeep(obj, keyPath, value) {
  const parts = keyPath.split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof cur[parts[i]] !== "object" || cur[parts[i]] === null) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  const leaf = parts[parts.length - 1];
  if (typeof cur[leaf] !== "string") cur[leaf] = value;
}

const nsSummary = [];
for (const [ns, kv] of extracted) {
  const file = path.join(ROOT, "src/i18n/en", `${ns}.json`);
  let json = {};
  try {
    json = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    // namespace does not exist yet in en — create it
  }
  let added = 0;
  for (const [k, v] of kv) {
    const before = JSON.stringify(json).length;
    setDeep(json, k, v);
    if (JSON.stringify(json).length !== before) added++;
  }
  writeFileSync(file, JSON.stringify(json, null, 2) + "\n");
  nsSummary.push({ ns, file: `src/i18n/en/${ns}.json`, added, total: kv.size });
}

console.log(`Extracted ${count} keys across ${extracted.size} namespaces:`);
for (const s of nsSummary) console.log(`  ${s.ns}: +${s.added} new (${s.total} seen) → ${s.file}`);

// Emit the untranslated-key report for the translation pass.
const report = {};
for (const [ns, kv] of extracted) report[ns] = Object.fromEntries(kv);
writeFileSync(path.join(ROOT, "scripts/round2-i18n-extracted.json"), JSON.stringify(report, null, 2));
console.log("Report: scripts/round2-i18n-extracted.json");
