// ROUND 2 — extract tx("key", "default") helper calls (dynamic-key pages:
// Coverage → pages:coverage.*, PartnerStats → pages:partner.*,
// NotFound → pages:notFound.*) into en/pages.json. Additive only.
// node scripts/round2-extract-tx-i18n.mjs

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

const MAPS = [
  { file: "src/pages/Coverage.tsx", ns: "pages:coverage" },
  { file: "src/pages/PartnerStats.tsx", ns: "pages:partner" },
  { file: "src/pages/NotFound.tsx", ns: "pages:notFound" },
];

const CALL_RE = /\btx\(\s*["'`]([a-zA-Z0-9_.]+)["'`]\s*,\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)/g;

const pagesFile = path.join(ROOT, "src/i18n/en/pages.json");
const pages = JSON.parse(readFileSync(pagesFile, "utf8"));

let count = 0;
for (const m of MAPS) {
  const text = readFileSync(path.join(ROOT, m.file), "utf8");
  const prefix = m.ns.split(":")[1];
  if (!pages[prefix]) pages[prefix] = {};
  for (const call of text.matchAll(CALL_RE)) {
    const key = call[1];
    let def;
    try {
      def = JSON.parse(call[2]);
    } catch {
      def = call[2].slice(1, -1);
    }
    setDeep(pages[prefix], key, def);
    count++;
  }
}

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

writeFileSync(pagesFile, JSON.stringify(pages, null, 2) + "\n");
console.log(`tx-helper keys canonicalized: ${count}`);
