// ═══════════════════════════════════════════════════════════════════════
// main.tsx — Learnyx Academy ET 🇪🇹 entry point
//
// CRITICAL: Do NOT add static imports to Vly platform tooling here.
// Any module that can fail at load-time (snapdom, vly-ai, etc.) MUST be
// imported lazily via React.lazy() so a failure cannot prevent React
// from mounting.  The previous static import of VlyToolbar caused
// @zumer/snapdom to be evaluated at module scope — if that threw,
// the entire app went blank with no recovery.
// ═══════════════════════════════════════════════════════════════════════

import { Toaster } from "@/components/ui/sonner";
import { UpdatePrompt } from "@/components/UpdatePrompt";
import { AppBootstrapProvider } from "@/components/AppBootstrap";
import { TourProvider } from "@/components/tour";
import AppPreloader from "@/components/AppPreloader";
import { RequireAuth } from "@/components/RequireAuth";
import { ThemeProvider } from "@/components/theme-provider";
import { MusicProvider } from "@/components/music-player";
import { useSchoolFeatureEnabled } from "@/hooks/useSchoolFeature";
import { useMatricOsEnabled } from "@/hooks/useMatricOsEnabled";
// SCROLLING — NATIVE BY DESIGN: the Lenis wheel-easing library was removed
// on purpose. It hijacked every wheel event and replayed it over 1.2s,
// which made trackpads feel rubbery, added main-thread work on every
// frame, and fought mobile momentum scrolling. Native scrolling is
// compositor-driven and frame-perfect on 60–120Hz displays. Scroll polish
// now comes from CSS (overscroll-behavior containment, scroll-behavior
// for programmatic jumps) — never from replacing the browser's pipeline.
// i18n — MUST be imported before any component that uses useTranslation.
// The import has a side effect: it initializes i18next + registers the
// language detector. English namespaces are bundled synchronously;
// other languages lazy-load on first switch.
import "@/i18n";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { useConvexAuth } from "convex/react";
import { ConvexReactClient } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import React, { StrictMode, useEffect, useRef, lazy, Suspense, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from "react-router";
import { ScrollManager } from "@/lib/navigation";
import { api } from "@/convex/_generated/api";
import "./index.css";
// Re-apply saved accessibility prefs (text scale, reduce motion, high
// contrast) before first render — see Settings → Accessibility.
import { applySavedA11yPrefs } from "@/lib/prefs";
applySavedA11yPrefs();

// ─── VlyToolbar: LAZY with error recovery ────────────────────────────
// Must be lazy — it statically imports @zumer/snapdom which can throw at
// module evaluation time in some production environments.  If the import
// fails we return a no-op component so the rest of the app is unaffected.
const VlyToolbar = lazy(() =>
  import("../vly-toolbar-readonly.tsx").catch(() => ({
    default: () => null,
  })),
);

// ─── Convex client: safe construction ────────────────────────────────
// Render can retain an older build-time value after a Blueprint update.
// Normalize the former dev deployment so auth and the backend workflow always
// target the same production Convex deployment.
let convex: ConvexReactClient;
try {
  convex = new ConvexReactClient(
    (import.meta as unknown as Record<string, Record<string, string>>).env
      ?.VITE_CONVEX_URL?.replace(
      "hearty-seahorse-455.convex.cloud",
      "flexible-bloodhound-758.convex.cloud",
    ) || "https://flexible-bloodhound-758.convex.cloud",
  );
} catch (e) {
  console.error("[Nexus] Failed to create Convex client:", e);
  // Placeholder that won't crash render — auth queries will return
  // undefined and RequireAuth will redirect to /auth.
  convex = null as unknown as ConvexReactClient;
}

// ─── Client-side error logger (fire-and-forget to systemEvents) ─────
// Sends errors to the admin Terminal tab.  Never throws — if Convex is
// down or the action fails, we silently keep the app running.
function logErrorToServer(source: string, err: unknown) {
  try {
    const message = err instanceof Error ? err.message : String(err ?? "unknown");
    const stack = err instanceof Error ? err.stack : undefined;
    convex?.action(api.systemEvents.logClientError, {
      message,
      source,
      stack,
      url: typeof location !== "undefined" ? location.href : undefined,
    }).catch(() => { /* observability must never break the flow */ });
  } catch {
    // If even constructing the action call fails, just console.error.
  }
}

// Lazy load route components for better code splitting
const Landing = lazy(() => import("./pages/Landing.tsx"));
const Coverage = lazy(() => import("./pages/Coverage.tsx"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy.tsx"));
const TermsOfService = lazy(() => import("./pages/TermsOfService.tsx"));
// Phase 6 — marketing pages (expanded footer destinations).
const AboutPage = lazy(() => import("./pages/marketing/About.tsx"));
const FaqPage = lazy(() => import("./pages/marketing/FAQ.tsx"));
const ToolsPage = lazy(() => import("./pages/marketing/Tools.tsx"));
const ContactPage = lazy(() => import("./pages/marketing/Contact.tsx"));
const PricingPage = lazy(() => import("./pages/marketing/Pricing.tsx"));
import {
  ForStudentsPage,
  ForTeachersPage,
  ForParentsPage,
  ForSchoolsPage,
} from "./pages/marketing/Audiences";
const AuthPage = lazy(() => import("./pages/Auth.tsx"));
const DashboardHome = lazy(() => import("./features/dashboard/DashboardHome.tsx"));
const LibraryBrowser = lazy(() => import("./features/library/LibraryBrowser.tsx"));
const Tutor = lazy(() => import("./features/tutor/TutorRoom.tsx"));
const Todos = lazy(() => import("./features/personal/TodosDesk.tsx"));
const Focus = lazy(() => import("./features/personal/FocusStudio.tsx"));
const Plans = lazy(() => import("./features/exams/StudyPlansDesk.tsx"));
const Journey = lazy(() => import("./features/personal/JourneyAnalytics.tsx"));
const CalendarPage = lazy(() => import("./features/personal/CalendarBoard.tsx"));
const Notes = lazy(() => import("./features/notes/NotesWorkspace.tsx"));
const Mistakes = lazy(() => import("./features/exams/MistakeLab.tsx"));
const MistakePractice = lazy(() => import("./features/exams/MistakePracticeRunner.tsx"));
const Flashcards = lazy(() => import("./features/exams/FlashcardsLab.tsx"));
const Achievements = lazy(() => import("./features/personal/AchievementsWall.tsx"));
const Groups = lazy(() => import("./features/community/SquadsHub.tsx"));
const Room = lazy(() => import("./features/community/SquadRoom.tsx"));
const Reader = lazy(() => import("./pages/Reader.tsx"));
const StudyCards = lazy(() => import("./features/exams/StudyCardsDesk.tsx"));
const SchoolAdmin = lazy(() => import("./features/admin/SchoolDirectorConsole.tsx"));
const SchoolSetup = lazy(() => import("./pages/marketing/SchoolSetup.tsx"));
const Settings = lazy(() => import("./features/personal/SettingsDesk.tsx"));
const Notifications = lazy(() => import("./features/personal/NotificationsInbox.tsx"));
const Upgrade = lazy(() => import("./features/personal/UpgradeDesk.tsx"));
const Admin = lazy(() => import("./features/admin/AdminConsole.tsx"));
const AdminContentUpload = lazy(() => import("./pages/AdminContentUpload.tsx"));
const MockExam = lazy(() => import("./features/exams/MockExamRoom.tsx"));
const MatricExam = lazy(() => import("./pages/MatricExam.tsx"));
const ExamPrep = lazy(() => import("./features/exams/ExamPrepHub.tsx"));
const DigitalExamPlayer = lazy(() => import("./features/exams/DigitalExamPlayer.tsx"));
const AptitudeHub = lazy(() => import("./features/exams/AptitudeHubMap.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
// ── Affiliate (promoter) program routes ──
// AffiliateRedirect handles /:code (LAST route). PartnerStats handles
// /partner/:secretToken and MUST be declared before the /:code catch-all
// so "partner" is never captured as a promoter code (it's also in the
// RESERVED_CODES list as a second guard).
const AffiliateRedirect = lazy(() => import("./pages/AffiliateRedirect.tsx"));
const PartnerStats = lazy(() => import("./pages/PartnerStats.tsx"));

// Route-transition loading fallback — the little sibling of the Insane L
// preloader. Same visual language: gold serif "L", orbit ring with a gold
// tracker dot, quiet mono label. Fully theme-aware via design tokens
// (warm parchment in light, obsidian in dark) — the old hardcoded-navy
// "N" Nexus loader is gone. One brand, one loading experience.
function RouteLoading() {
  return (
    <div
      role="status"
      aria-label="Loading page"
      className="flex min-h-screen items-center justify-center bg-background px-6"
    >
      <div className="text-center">
        {/* Orbit ring + gold tracker dot, matching the boot preloader */}
        <div className="relative mx-auto flex size-14 items-center justify-center">
          <div
            className="absolute inset-0 rounded-full border border-primary/25"
            style={{ animation: "preloader-orbit-1 2.5s linear infinite" }}
          />
          <div className="absolute -top-[1px] left-1/2 -translate-x-1/2 size-1.5 rounded-full bg-primary" />
          <div className="flex size-10 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 font-serif text-xl font-black text-primary">
            L
          </div>
        </div>
        <p className="mt-4 font-mono text-[9px] font-bold uppercase tracking-[0.35em] text-muted-foreground">
          Loading
        </p>
      </div>
    </div>
  );
}

/** Error boundary that catches lazy-load / chunk-fetch failures and offers a
 *  retry button instead of a dead page.  Logs to admin Terminal. */
class LazyErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: "" };
  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || "Failed to load this page.",
    };
  }
  componentDidCatch(err: Error) {
    console.error("[LazyErrorBoundary]", err);
    logErrorToServer("LazyErrorBoundary", err);
    const showRecovery = (window as unknown as Record<string, (msg: string) => void>).__NEXUS_SHOW_RECOVERY;
    if (showRecovery) {
      showRecovery(this.state.message || err.message);
    }
  }
  retry = () => {
    this.setState({ hasError: false, message: "" });
    try { sessionStorage.clear(); } catch { /* ignore */ }
    const url = new URL(window.location.href);
    url.searchParams.set("_t", String(Date.now()));
    window.location.href = url.toString();
  };
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background p-6">
          <div className="max-w-md text-center glass-panel rounded-2xl p-8">
            <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-destructive/10">
              <svg className="size-6 text-destructive" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
              </svg>
            </div>
            <p className="text-sm font-semibold text-foreground">
              Something went wrong loading this page
            </p>
            <p className="mt-2 text-xs text-muted-foreground break-words">
              {this.state.message}
            </p>
            <button
              onClick={this.retry}
              className="mt-5 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/** Silent error boundary — if VlyToolbar crashes it renders nothing. */
class ToolbarErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: Error) {
    console.warn("[VlyToolbar] Caught error, toolbar disabled:", err.message);
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

/** Hard guard so runtime errors never leave the app as a blank page.
 *  Logs to admin Terminal for full visibility. */
class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string; stack: string }
> {
  state = { hasError: false, message: "", stack: "" };
  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error.message || "Unknown runtime error",
      stack: error.stack || "",
    };
  }
  componentDidCatch(err: Error) {
    console.error("[Nexus] Root crash:", err);
    logErrorToServer("RootErrorBoundary", err);
    const showRecovery = (window as unknown as Record<string, (msg: string) => void>).__NEXUS_SHOW_RECOVERY;
    if (showRecovery) {
      showRecovery(this.state.message || err.message);
    }
  }
  retry = () => {
    this.setState({ hasError: false, message: "", stack: "" });
    try { sessionStorage.clear(); } catch { /* ignore */ }
    const url = new URL(window.location.href);
    url.searchParams.set("_t", String(Date.now()));
    window.location.href = url.toString();
  };
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-6">
          <div className="max-w-lg text-center">
            <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-destructive/10">
              <svg className="size-7 text-destructive" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
              </svg>
            </div>
            <p className="text-base font-semibold">Something went wrong</p>
            <p className="mt-2 text-xs text-muted-foreground break-words">
              {this.state.message}
            </p>
            {this.state.stack && (
              <pre className="mt-3 text-left text-[10px] leading-4 text-muted-foreground/80 max-h-40 overflow-auto rounded border border-border/60 p-2">
                {this.state.stack}
              </pre>
            )}
            <button
              onClick={this.retry}
              className="mt-5 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ═══════════════════════════════════════════════════════════════════════
// PAGE TRANSITION — THE KEY FIX
// ═══════════════════════════════════════════════════════════════════════
// ROOT CAUSE of blank-page-on-refresh: this component used
// `initial={{ opacity: 0 }}` on EVERY mount — including the initial page
// load / hard refresh.  When framer-motion's animation didn't fire
// (StrictMode double-mount race, Convex reconnect causing Suspense
// re-suspend, or edge cases with the key prop), the page stayed
// permanently at opacity: 0 — invisible.
//
// FIX: Skip the initial animation on the FIRST mount (page load / refresh)
// so content is immediately visible.  Only animate on subsequent SPA
// navigations (route changes within the app).
// ═══════════════════════════════════════════════════════════════════════

/** Route change fade — deliberately minimal.
 *
 * PERFORMANCE BUDGET: transitions target ~100-180ms total. Learnyx is an
 * education app — perceived speed beats spectacle. Opacity + 4px lift are
 * compositor-only properties (no layout, no paint), so the animation runs
 * on the GPU even on low-end phones. First mount renders instantly
 * (initial=false) so hard refreshes never flash. */
function PageTransition({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const isFirstMount = useRef(true);

  // After the first mount completes, enable animations for future navigations
  useEffect(() => {
    const t = setTimeout(() => {
      isFirstMount.current = false;
    }, 100); // Small delay to ensure first render is fully committed
    return () => clearTimeout(t);
  }, []);

  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return (
    <motion.div
      key={location.pathname}
      // On first mount: `initial={false}` means framer-motion applies the
      // `animate` values directly with NO entry animation → content is
      // immediately visible at opacity: 1.
      // On SPA navigation: the ref is false, so the quick fade plays.
      initial={
        prefersReduced || isFirstMount.current
          ? false
          : { opacity: 0, y: 4 }
      }
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: "easeOut" }}
      className="min-h-screen"
    >
      {children}
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// CONTENT SAFETY NET
// ═══════════════════════════════════════════════════════════════════════
// Nuclear option: if 5 seconds pass and the root element still has no
// visible content (everything stuck at opacity: 0, or Suspense never
// resolved), we force-inject CSS that overrides ALL framer-motion
// opacity values to 1.  This guarantees the user NEVER sees a blank
// page, even if every other mechanism fails.
// ═══════════════════════════════════════════════════════════════════════

function ContentSafetyNet() {
  const fired = useRef(false);

  useEffect(() => {
    const SAFETY_MS = 5000;
    const timer = setTimeout(() => {
      if (fired.current) return;
      fired.current = true;

      const root = document.getElementById("root");
      if (!root) return;

      // Check if root has any visible children with actual content
      const allEls = root.querySelectorAll("*");
      let hasVisibleContent = false;
      for (const el of allEls) {
        const html = el as HTMLElement;
        if (html.offsetHeight === 0 && html.offsetWidth === 0) continue;
        const style = window.getComputedStyle(html);
        const opacity = parseFloat(style.opacity);
        if (isNaN(opacity) || opacity < 0.05) continue;
        // Has non-zero size and visible opacity → content is showing
        hasVisibleContent = true;
        break;
      }

      if (hasVisibleContent) return; // All good, nothing to do

      // EMERGENCY: Force all elements visible
      console.warn("[Nexus] ContentSafetyNet triggered — forcing all content visible");
      logErrorToServer("ContentSafetyNet", new Error("Content invisible after 5s — forced opacity override"));

      const id = "nexus-safety-net-override";
      if (document.getElementById(id)) return; // Already injected
      const style = document.createElement("style");
      style.id = id;
      style.textContent = `
        #root * { opacity: 1 !important; transform: none !important; }
        #root .nexus-safety-net-hidden { display: none !important; }
      `;
      document.head.appendChild(style);

      // Remove the override after 2s — by then framer-motion should have caught up
      setTimeout(() => {
        style.remove();
      }, 2000);
    }, SAFETY_MS);

    return () => clearTimeout(timer);
  }, []);

  return null;
}

// ═══════════════════════════════════════════════════════════════════════
// GLOBAL ERROR CAPTOR
// ═══════════════════════════════════════════════════════════════════════
// Captures window.onerror and unhandledrejection AFTER React mounts.
// Logs to admin Terminal.  The index.html already handles pre-mount
// errors (script failures, dynamic import failures), this covers
// post-mount runtime errors that slip through error boundaries.
//
// NOISE CONTROL — this captor used to forward EVERY uncaught error and
// rejection straight to the admin Terminal, which flooded the event feed
// and drove the 24h "error rate" stat into double digits from pure noise:
//   • benign browser messages (ResizeObserver loop, cross-origin "Script
//     error.", extension-injected DOM races, unload aborts, socket
//     reconnects),
//   • the SAME rejection repeated in a reactive retry loop,
//   • one broken browser extension generating dozens of events per visit.
// Now: benign classes are filtered locally, identical fingerprints are
// capped at 3 reports per session, and a global 20/minute flood valve
// bounds the worst case. Real app errors (error boundaries) bypass this
// path entirely and are always reported.
// ═══════════════════════════════════════════════════════════════════════

/** Error classes that carry no actionable app signal. */
function isBenignGlobalError(message: string, stack?: string): boolean {
  const m = (message ?? "").toLowerCase();
  const s = (stack ?? "").toLowerCase();
  const haystack = `${m} ${s}`;
  // Browser layout/animation observation loops — never actionable.
  if (m.includes("resizeobserver loop")) return true;
  // Cross-origin scripts are masked by the browser to "Script error." —
  // no message, no stack, no signal.
  if (m === "script error." || m === "script error") return true;
  // Browser extensions inject DOM/scripts that race the app. Errors whose
  // frames live inside an extension origin are not our bugs.
  if (haystack.includes("chrome-extension://") ||
      haystack.includes("moz-extension://") ||
      haystack.includes("safari-extension://") ||
      haystack.includes("edge-extension://")) return true;
  // Extension/translate DOM races (classic "removeChild" / "not a child"
  // errors triggered by third-party DOM mutation).
  if ((m.includes("removechild") || m.includes("not a child of this node")) &&
      haystack.includes("translate")) return true;
  // Chunk-load failures are already surfaced + retried by the error
  // boundary (and pre-mount by index.html) — skip the raw duplicates.
  if (m.includes("loading chunk") || m.includes("dynamically imported") ||
      m.includes("failed to fetch dynamically imported module")) return true;
  // Navigation-time aborts: requests cancelled because the page is going
  // away (reload/close) — the browser reports them, the app didn't fail.
  if (m.includes("err_aborted") || m.includes("aborterror") ||
      m.includes("the user aborted a request") || m.includes("err_network_changed")) return true;
  // Realtime socket churn — Convex's client reconnects on its own.
  if (m.includes("websocket connection") && (m.includes("failed") || m.includes("closed"))) return true;
  // Third-party frame/storage denials (iframes, private-mode extensions).
  if (m.includes("blocked a frame with origin") ||
      m.includes("access to storage is not available") ||
      m.includes("permission denied to access property")) return true;
  return false;
}

/** Per-session report caps: 3 per identical fingerprint, 20 per minute. */
const clientErrorCounts = new Map<string, number>();
const clientErrorTimestamps: number[] = [];
const MAX_REPORTS_PER_FINGERPRINT = 3;
const MAX_REPORTS_PER_MINUTE = 20;

function shouldReportGlobalError(source: string, message: string): boolean {
  const fingerprint = `${source}|${message.slice(0, 200)}`;
  const count = clientErrorCounts.get(fingerprint) ?? 0;
  if (count >= MAX_REPORTS_PER_FINGERPRINT) return false;

  const now = Date.now();
  while (clientErrorTimestamps.length > 0 && now - clientErrorTimestamps[0]! > 60_000) {
    clientErrorTimestamps.shift();
  }
  if (clientErrorTimestamps.length >= MAX_REPORTS_PER_MINUTE) return false;

  clientErrorCounts.set(fingerprint, count + 1);
  clientErrorTimestamps.push(now);
  return true;
}

function GlobalErrorCaptor() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      const message = event.message ?? "";
      const stack = event.error instanceof Error ? event.error.stack : undefined;
      if (isBenignGlobalError(message, stack)) {
        console.warn("[Nexus] Suppressed benign global error:", message);
        return;
      }
      if (!shouldReportGlobalError("window.onerror", message)) {
        console.error("[Nexus] Uncaught error (deduped):", event.error ?? message);
        return;
      }
      console.error("[Nexus] Uncaught error:", event.error);
      logErrorToServer("window.onerror", event.error || message);
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const message = reason instanceof Error ? reason.message : String(reason ?? "unknown");
      const stack = reason instanceof Error ? reason.stack : undefined;
      if (isBenignGlobalError(message, stack)) {
        console.warn("[Nexus] Suppressed benign rejection:", message);
        return;
      }
      if (!shouldReportGlobalError("window.unhandledrejection", message)) {
        console.error("[Nexus] Unhandled rejection (deduped):", reason);
        return;
      }
      console.error("[Nexus] Unhandled rejection:", reason);
      logErrorToServer("window.unhandledrejection", reason);
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}

/** Holds the preloader until the app is genuinely ready.
 *  First visit in a tab: cinematic preloader plays once.
 *  Every refresh after that: preloader skipped, content renders instantly. */
function PreloaderGate({ children }: { children: React.ReactNode }) {
  const booted = useRef(false);
  const [ready, setReady] = React.useState(() => {
    try {
      const already = sessionStorage.getItem("nexus-booted") === "true";
      if (already) {
        const boot = document.getElementById("nexus-boot-screen");
        if (boot) boot.remove();
      }
      return already;
    } catch { return false; }
  });

  React.useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    (window as unknown as Record<string, boolean>).__NEXUS_MOUNTED = true;
    const boot = document.getElementById('nexus-boot-screen');
    if (boot) {
      boot.classList.add('nexus-hidden');
      const onEnd = () => boot.remove();
      boot.addEventListener('transitionend', onEnd, { once: true });
      setTimeout(onEnd, 500);
    }
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setReady(true);
          try { sessionStorage.setItem("nexus-booted", "true"); } catch {}
        });
      });
    };
    if (document.readyState === "complete") {
      finish();
    } else {
      window.addEventListener("load", finish, { once: true });
    }
    const safety = window.setTimeout(finish, 1500);
    return () => {
      window.removeEventListener("load", finish);
      window.clearTimeout(safety);
    };
  }, []);

  return (
    <>
      <AppPreloader ready={ready} />
      {children}
    </>
  );
}

/** Auto-closes the OAuth popup once auth settles. Must live inside
 * ConvexAuthProvider so it can read the auth state. */
function OAuthPopupCloser() {
  const { isLoading } = useConvexAuth();
  useEffect(() => {
    if (window.name !== "nexus-google-auth") return;
    if (isLoading) return;
    // Auth settled — close popup so parent picks up the new session
    const t = setTimeout(() => window.close(), 500);
    return () => clearTimeout(t);
  }, [isLoading]);
  return null;
}

function RouteSyncer() {
  const location = useLocation();
  useEffect(() => {
    window.parent.postMessage(
      { type: "iframe-route-change", path: location.pathname },
      "*",
    );
  }, [location.pathname]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.data?.type === "navigate") {
        if (event.data.direction === "back") window.history.back();
        if (event.data.direction === "forward") window.history.forward();
      }
    }
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  return null;
}

/**
 * SchoolFeatureGate — wraps a route element. When SCHOOL_FEATURE_ENABLED
 * is OFF, redirects to `redirectTo` (default "/"). When ON or loading,
 * renders the children. Mirrors the useLanguage gate hook pattern.
 *
 * Used by:
 *   • /for-schools → redirects to / when off
 *   • /school-admin → redirects to /dashboard when off
 *
 * The admin's /admin → Schools management tab is NOT gated (the admin
 * can prepare a school's setup before going live).
 */
function SchoolFeatureGate({
  children,
  redirectTo = "/",
}: {
  children: React.ReactNode;
  redirectTo?: string;
}) {
  const { enabled, loading } = useSchoolFeatureEnabled();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !enabled) {
      navigate(redirectTo, { replace: true });
    }
  }, [loading, enabled, navigate, redirectTo]);
  if (!loading && !enabled) return null;
  return <>{children}</>;
}

/**
 * MATRIC OS ROUTE SWITCH — /mock-exam serves the deterministic non-AI
 * exam engine when MATRIC_OS_ENABLED (default ON), and the legacy
 * AI-generated mock exam page when the admin flips the key off. Both
 * engines share the route; both keep their own history tables readable.
 */
function MatricExamRouteSwitch() {
  const { enabled } = useMatricOsEnabled();
  return enabled ? <MatricExam /> : <MockExam />;
}

// ─── Mount ────────────────────────────────────────────────────────────
const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <RootErrorBoundary>
        {/* VlyToolbar: lazy-loaded, wrapped in both Suspense (for chunk
            loading) and ToolbarErrorBoundary (for render crashes). If
            either fails, the app is unaffected. */}
        <Suspense fallback={null}>
          <ToolbarErrorBoundary>
            <VlyToolbar />
          </ToolbarErrorBoundary>
        </Suspense>
        <ConvexAuthProvider client={convex}>
          <OAuthPopupCloser />
          {/* AppBootstrap — the ONE home of the app-shell queries (profile,
              admin check, feature flags, tour). Every consumer below reads
              them via useAppBootstrap() instead of subscribing separately.
              See the file header for the free-plan usage-spike story. */}
          <AppBootstrapProvider>
          <ThemeProvider>
            <MusicProvider>
              <PreloaderGate>
                <BrowserRouter>
                  <TourProvider>
                  <RouteSyncer />
                  <ScrollManager />
                  <ContentSafetyNet />
                  <GlobalErrorCaptor />
                  <Suspense fallback={<RouteLoading />}>
                    <LazyErrorBoundary>
                      <PageTransition>
                        <Routes>
                          <Route path="/" element={<Landing />} />
                          <Route
                            path="/auth"
                            element={<AuthPage redirectAfterAuth="/dashboard" />}
                          />
                          <Route path="/coverage" element={<Coverage />} />
                          <Route path="/privacy" element={<PrivacyPolicy />} />
                          <Route path="/terms" element={<TermsOfService />} />
                          {/* Phase 6 — new marketing pages */}
                          <Route path="/about" element={<AboutPage />} />
                          <Route path="/faq" element={<FaqPage />} />
                          <Route path="/help" element={<FaqPage />} />
                          <Route path="/tools" element={<ToolsPage />} />
                          <Route path="/contact" element={<ContactPage />} />
                          <Route path="/pricing" element={<PricingPage />} />
                          <Route path="/for-students" element={<ForStudentsPage />} />
                          <Route path="/for-teachers" element={<ForTeachersPage />} />
                          <Route path="/for-parents" element={<ForParentsPage />} />
                          {/* /for-schools — gated on SCHOOL_FEATURE_ENABLED.
                              When off, redirects to / (no broken/error state,
                              never exposes that the feature exists but is "off"). */}
                          <Route
                            path="/for-schools"
                            element={
                              <SchoolFeatureGate>
                                <ForSchoolsPage />
                              </SchoolFeatureGate>
                            }
                          />
                          {/* /school-admin — director dashboard. Gated on
                              SCHOOL_FEATURE_ENABLED. When off, redirects to
                              /dashboard even for an already-designated director. */}
                          <Route
                            path="/school-admin"
                            element={
                              <SchoolFeatureGate redirectTo="/dashboard">
                                <SchoolAdmin />
                              </SchoolFeatureGate>
                            }
                          />
                          {/* /school-setup — guided wizard for school directors
                              to request setup. Gated on SCHOOL_FEATURE_ENABLED. */}
                          <Route
                            path="/school-setup"
                            element={
                              <SchoolFeatureGate>
                                <SchoolSetup />
                              </SchoolFeatureGate>
                            }
                          />
                          {/* /library — the Library browser (Round 2 split:
                              /dashboard is the study home, /library is the
                              browsing shelf). Public visitors get redirected
                              to auth if they try to open a resource. */}
                          <Route
                            path="/library"
                            element={
                              <RequireAuth>
                                <LibraryBrowser />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/dashboard"
                            element={
                              <RequireAuth>
                                <DashboardHome />
                              </RequireAuth>
                            }
                          />
                          {/* /exam-prep — the Exam Prep Hub. Auth-gated like
                              the other student pages. */}
                          <Route
                            path="/exam-prep"
                            element={
                              <RequireAuth>
                                <ExamPrep />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/tutor"
                            element={
                              <RequireAuth>
                                <Tutor />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/todos"
                            element={
                              <RequireAuth>
                                <Todos />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/focus"
                            element={
                              <RequireAuth>
                                <Focus />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/plans"
                            element={
                              <RequireAuth>
                                <Plans />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/journey"
                            element={
                              <RequireAuth>
                                <Journey />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/calendar"
                            element={
                              <RequireAuth>
                                <CalendarPage />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/notes"
                            element={
                              <RequireAuth>
                                <Notes />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/mistakes"
                            element={
                              <RequireAuth>
                                <Mistakes />
                              </RequireAuth>
                            }
                          />
                          {/* /mistakes/practice/:mistakeId — the focused
                              "practice similar" experience: real past-paper
                              questions on the same topic as one mistake,
                              scored server-side, one review event per
                              session. Auth-gated like the rest of the loop. */}
                          <Route
                            path="/mistakes/practice/:mistakeId"
                            element={
                              <RequireAuth>
                                <MistakePractice />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/flashcards"
                            element={
                              <RequireAuth>
                                <Flashcards />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/study-cards"
                            element={
                              <RequireAuth>
                                <StudyCards />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/achievements"
                            element={
                              <RequireAuth>
                                <Achievements />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/groups"
                            element={
                              <RequireAuth>
                                <Groups />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/rooms/:roomId"
                            element={
                              <RequireAuth>
                                <Room />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/read/:contentId"
                            element={
                              <RequireAuth>
                                <Reader />
                              </RequireAuth>
                            }
                          />
                          {/* /exam-prep/digital/:contentId — the digital exam
                              engine. Converts any past paper PDF into a
                              fully digital question-by-question paper and
                              plays it in Practice or Exam mode. Auth-gated:
                              conversions are per-user claims and attempts
                              are personal. */}
                          <Route
                            path="/exam-prep/digital/:contentId"
                            element={
                              <RequireAuth>
                                <DigitalExamPlayer />
                              </RequireAuth>
                            }
                          />
                          {/* /mock-exam — MATRIC OS route switch. When
                              MATRIC_OS_ENABLED (default on), serves the
                              deterministic non-AI exam engine: instant
                              assembly from the verified ESSLCE question
                              vault, server-authoritative timer, secure
                              scoring, zero AI providers in the critical
                              path. When the admin flips the key off, the
                              legacy AI-generated mock exam page is served
                              unchanged — instant rollback, history
                              preserved on both sides. */}
                          <Route
                            path="/mock-exam"
                            element={
                              <RequireAuth>
                                <MatricExamRouteSwitch />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/aptitude-hub"
                            element={
                              <RequireAuth>
                                <AptitudeHub />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/settings"
                            element={
                              <RequireAuth>
                                <Settings />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/notifications"
                            element={
                              <RequireAuth>
                                <Notifications />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/upgrade"
                            element={
                              <RequireAuth>
                                <Upgrade />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/admin"
                            element={
                              <RequireAuth>
                                <Admin />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="/admin/content-upload"
                            element={
                              <RequireAuth>
                                <AdminContentUpload />
                              </RequireAuth>
                            }
                          />
                          {/* ── /partner/:secretToken — promoter stats page
                              (no login, token-gated, aggregate-only). MUST
                              be registered BEFORE the /:code catch-all so
                              the literal segment "partner" wins. */}
                          <Route
                            path="/partner/:secretToken"
                            element={<PartnerStats />}
                          />
                          {/* ── /:code — affiliate promoter links. THE LAST
                              top-level route, immediately before the
                              NotFound catch-all, so every real route always
                              wins over a promoter code. Valid code + program
                              enabled → store attribution + throttled visit
                              ping + redirect to /. Unknown code or program
                              off → silent redirect to / (a promoter's bio
                              link must never look broken). Non-code paths
                              fall through to NotFound. */}
                          <Route path=":code" element={<AffiliateRedirect />} />
                          <Route path="*" element={<NotFound />} />
                        </Routes>
                      </PageTransition>
                    </LazyErrorBoundary>
                  </Suspense>
                  </TourProvider>
                </BrowserRouter>
              </PreloaderGate>
              <Toaster />
              <UpdatePrompt />
            </MusicProvider>
          </ThemeProvider>
          </AppBootstrapProvider>
        </ConvexAuthProvider>
      </RootErrorBoundary>
    </StrictMode>,
  );
} else {
  // If #root doesn't exist, something is very wrong with index.html.
  document.body.textContent =
    "Learnyx Academy ET failed to start. Please hard-refresh the page (Ctrl+Shift+R).";
}
