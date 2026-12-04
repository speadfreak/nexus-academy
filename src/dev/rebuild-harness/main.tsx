// REBUILD HARNESS — mounts any REBUILT page against the stubbed backend.
//
//   npx vite --config vite.config.rebuild-harness.ts --port 5200
//   open http://localhost:5200/rebuild-harness.html?page=dashboard&theme=dark&state=default
//
// Params:
//   page   — key from the registry (missing/absent → a chooser lists all)
//   theme  — light | dark (written to the same localStorage key the real
//            theme provider reads, before React mounts)
//   state  — default | empty | loading (drives fixture resolution)
//
// DEV-ONLY: never imported by the production bundle.

import "@/i18n";
import "@/index.css";

import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { AppBootstrapProvider } from "@/components/AppBootstrap";
import { PAGES } from "./registry";

const params = new URLSearchParams(window.location.search);
const pageKey = params.get("page") ?? "";
const themeParam = params.get("theme");
const stateParam = params.get("state");

// Theme: mirror the real provider's storage keys so it boots into the
// requested mode (the provider honors a stored choice only when the
// explicit-choice flag is set — see theme-provider.tsx).
if (themeParam === "light" || themeParam === "dark") {
  try {
    localStorage.setItem("nexus-theme", themeParam);
    localStorage.setItem("nexus-theme-explicit", "1");
  } catch {
    /* private mode — theme falls back to system */
  }
}

// State: consulted by the fixture resolver at query time.
window.__REBUILD_STATE__ =
  stateParam === "empty" || stateParam === "loading" ? stateParam : "default";

const entry = PAGES[pageKey];

function Chooser() {
  return (
    <div className="mx-auto max-w-3xl p-10">
      <h1 className="font-display text-3xl font-bold">Rebuild harness</h1>
      <p className="mt-2 text-muted-foreground">
        Add <code>?page=&lt;key&gt;</code> (and optionally{" "}
        <code>&theme=dark</code>, <code>&state=empty|loading</code>). Pages
        registered so far:
      </p>
      <ul className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {Object.entries(PAGES).map(([key, e]) => (
          <li key={key}>
            <a
              href={`?page=${key}`}
              className="block rounded-xl border border-border bg-card p-3 text-sm font-semibold transition-colors hover:border-primary/40 hover:text-primary"
            >
              {key}
              <span className="mt-1 block text-xs font-normal text-muted-foreground">
                {e.path} — {e.title}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Harness() {
  if (!entry) return <Chooser />;
  const Page = lazy(entry.load);
  return (
    <AppBootstrapProvider>
      <ThemeProvider>
        <MemoryRouter initialEntries={[entry.path]}>
          <Suspense
            fallback={
              <div className="flex min-h-[100dvh] items-center justify-center text-sm text-muted-foreground">
                Loading harness page…
              </div>
            }
          >
            <Routes>
              <Route path="*" element={<Page />} />
            </Routes>
          </Suspense>
          <Toaster position="top-center" />
        </MemoryRouter>
      </ThemeProvider>
    </AppBootstrapProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Harness />
  </StrictMode>,
);
