// ═══════════════════════════════════════════════════════════════════════
// CinematicNav — the floating glass pill nav shared by the Landing page
// and MarketingLayout (all public pages).
//
// BEHAVIOR
//   • Transparent at top; morphs on scroll: compacts (h-16 → h-[52px]),
//     gains blur + border + shadow. Hides on scroll-down, returns on
//     scroll-up (spring, transform-only).
//   • Thin gold scroll-progress line across the very top (framer-motion
//     useScroll → scaleX; never re-renders React).
//   • Sliding active-item highlight (shared layoutId) follows hover and,
//     when nothing is hovered, the caller-supplied active section.
//   • Desktop mega-menu: a trigger opens a glass panel with live previews.
//     Opens on hover (mouse) AND on focus/ArrowDown (keyboard) — fully
//     keyboard + screen-reader usable (aria-expanded, aria-controls,
//     Escape closes, focus-out and outside-click close).
//   • Mobile: full-screen Radix Dialog menu — staggered link reveal, 44px+
//     tap targets, theme + language controls, auth-aware CTA pinned at the
//     bottom with safe-area inset. Radix provides focus containment,
//     Escape, scroll-lock and ARIA wiring.
//   • Theme toggle: Sun/Moon icon morph (rotate + scale crossfade).
//
// All user-facing strings come from i18n (landing:nav.* — 4 languages);
// callers pass pre-localized link labels, so MarketingLayout can reuse
// footer:links.* and Landing can reuse landing:nav.*.
// ═══════════════════════════════════════════════════════════════════════

import {
  Suspense,
  useCallback,
  useEffect,
  lazy,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AnimatePresence,
  motion,
  useScroll,
  useSpring,
} from "framer-motion";
import { Menu, Moon, Sun } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useTheme } from "@/components/theme-provider";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

export interface CinematicNavLink {
  /** Stable key (also used for the sliding highlight). */
  key: string;
  /** Pre-localized label (caller resolves via i18n). */
  label: string;
  href: string;
  /** true → plain <a> (in-page anchor), false → router <Link>. */
  anchor?: boolean;
  /** Mega-menu panel id (must exist in `megaPanels`). */
  mega?: string;
}

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

// The Radix-Dialog mobile menu lives in its own chunk — it is the only
// part of the public nav that needs Radix Dialog, and it is opened at
// most once per visit. Lazy + prefetched on the first hamburger
// pointerdown so the open feels instant without ever landing this code
// in the homepage's LCP-critical boot path.
const CinematicMobileMenu = lazy(() => import("./CinematicMobileMenu"));

let mobileMenuPrefetched = false;
function prefetchMobileMenu() {
  if (mobileMenuPrefetched) return;
  mobileMenuPrefetched = true;
  void import("./CinematicMobileMenu").catch(() => undefined);
}

// ── Theme toggle with the smoother icon morph ───────────────────────────
function ThemeToggle({ compact }: { compact?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={cn(
        "interactive-press relative inline-flex items-center justify-center overflow-hidden rounded-full border border-border bg-white/[0.03] text-muted-foreground transition-colors hover:text-foreground",
        compact ? "size-10" : "size-9",
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          initial={{ rotate: -80, opacity: 0, scale: 0.55 }}
          animate={{ rotate: 0, opacity: 1, scale: 1 }}
          exit={{ rotate: 80, opacity: 0, scale: 0.55 }}
          transition={{ duration: 0.28, ease: EASE }}
          className="inline-flex"
        >
          {dark ? (
            <Sun className="size-4" aria-hidden />
          ) : (
            <Moon className="size-4" aria-hidden />
          )}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

// ── Mega menu trigger + panel (desktop) ─────────────────────────────────
function MegaItem({
  link,
  open,
  active,
  onToggle,
  onOpen,
  onOpenWithFocus,
  onScheduleClose,
  onCancelClose,
  panelId,
  children,
  panel,
}: {
  link: CinematicNavLink;
  open: boolean;
  active: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onOpenWithFocus: () => void;
  onScheduleClose: () => void;
  onCancelClose: () => void;
  panelId: string;
  children: ReactNode;
  panel?: ReactNode;
}) {
  const itemRef = useRef<HTMLDivElement | null>(null);

  return (
    <div
      ref={itemRef}
      className="relative"
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        onCancelClose();
        onOpen();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse") return;
        onScheduleClose();
      }}
    >
      <a
        href={link.href}
        onFocus={onOpen}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            // Open (if closed) and move focus to the panel's first link.
            onOpenWithFocus();
          }
        }}
        aria-haspopup={panel ? "true" : undefined}
        aria-expanded={panel ? open : undefined}
        aria-controls={panel ? panelId : undefined}
        className={cn(
          "relative flex h-11 items-center rounded-full px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring",
          active || open
            ? "text-foreground"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        {(active || open) && (
          <motion.span
            layoutId="cinematic-nav-highlight"
            className="absolute inset-0 rounded-full border border-white/10 bg-white/[0.07]"
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          />
        )}
        <span className="relative z-10">{children}</span>
      </a>

      <AnimatePresence>
        {panel && open ? (
          <motion.div
            id={panelId}
            role="group"
            aria-label={link.label}
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: EASE }}
            onPointerEnter={onCancelClose}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") onScheduleClose();
            }}
            className="absolute left-1/2 top-full z-50 w-[min(92vw,44rem)] -translate-x-1/2 pt-3"
          >
            <div className="glass-panel overflow-hidden rounded-2xl p-4 shadow-[0_24px_70px_-24px_rgb(0_0_0/0.5)]">
              {panel}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

// ── Main component ──────────────────────────────────────────────────────
export function CinematicNav({
  links,
  megaPanels,
  activeKey,
  ariaLabel = "Main",
}: {
  links: CinematicNavLink[];
  /** Mega panel content keyed by panel id. */
  megaPanels?: Record<string, ReactNode>;
  /** The currently active section/link key (caller tracks on Landing). */
  activeKey?: string;
  ariaLabel?: string;
}) {
  const { t } = useTranslation(["landing"]);
  const { isLoading, isAuthenticated } = useAuth();
  const authed = !isLoading && isAuthenticated;

  // ── Scroll morph + hide/show ────────────────────────────────────────
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      const delta = y - lastY.current;
      if (y > 160 && delta > 4) setHidden(true);
      else if (delta < -4 || y <= 160) setHidden(false);
      lastY.current = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // ── Gold page-progress line (spring-smoothed, transform only) ───────
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 30,
    mass: 0.4,
  });

  // ── Hover highlight ─────────────────────────────────────────────────
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  // ── Mega menu state ─────────────────────────────────────────────────
  const [openMega, setOpenMega] = useState<string | null>(null);
  const closeTimer = useRef<number | null>(null);
  const navRootRef = useRef<HTMLElement | null>(null);

  const scheduleClose = useCallback(() => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpenMega(null), 160);
  }, []);
  const cancelClose = useCallback(() => {
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);
  const openPanel = useCallback(
    (key: string, focusFirst = false) => {
      cancelClose();
      setOpenMega(key);
      if (focusFirst) {
        // Move focus into the panel's first link for keyboard users.
        // Double rAF: one frame for React to commit, one for the browser
        // to lay the mounted panel out.
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const panel = document.getElementById(`mega-panel-${key}`);
            (panel?.querySelector("a, button") as HTMLElement | null)?.focus();
          });
        });
      }
    },
    [cancelClose],
  );

  // Escape + outside-click + focus-out close the mega panel.
  useEffect(() => {
    if (!openMega) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMega(null);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (!navRootRef.current?.contains(e.target as Node)) setOpenMega(null);
    };
    const onFocusIn = (e: FocusEvent) => {
      if (!navRootRef.current?.contains(e.target as Node)) setOpenMega(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [openMega]);

  // ── Mobile full-screen menu ─────────────────────────────────────────
  const [menuOpen, setMenuOpen] = useState(false);

  // ── CTA ─────────────────────────────────────────────────────────────
  const ctaLabel = authed
    ? t("landing:nav.openApp")
    : t("landing:nav.getStarted");
  const ctaTo = authed ? "/dashboard" : "/auth?returnTo=%2Fdashboard";

  const megaLink = (link: CinematicNavLink) =>
    link.mega && megaPanels?.[link.mega] ? link : null;

  return (
    <>
      <motion.header
        ref={navRootRef}
        animate={{ y: hidden && !openMega ? "-110%" : "0%" }}
        transition={{ type: "spring", stiffness: 320, damping: 34 }}
        className="fixed inset-x-0 top-0 z-50 will-change-transform"
      >
        {/* Gold scroll-progress line — the signature thread */}
        <motion.div
          aria-hidden
          className="absolute inset-x-0 top-0 z-[60] h-[2px] origin-left bg-gradient-to-r from-amber-400 via-amber-300 to-emerald-400"
          style={{ scaleX: progress }}
        />

        <div className="px-2 pt-2 sm:px-4 sm:pt-3">
          <motion.nav
            aria-label={ariaLabel}
            animate={{ height: scrolled ? 52 : 64 }}
            transition={{ type: "spring", stiffness: 300, damping: 34 }}
            className={cn(
              "nav-glass mx-auto flex max-w-5xl items-center justify-between gap-2 rounded-full px-3 sm:px-4",
              scrolled
                ? "border border-border/70 bg-background/80 shadow-[0_10px_40px_-12px_rgb(0_0_0/0.35)] backdrop-blur-xl"
                : "border border-transparent bg-transparent",
            )}
          >
            {/* Brand */}
            <Link
              to="/"
              className="flex h-11 shrink-0 items-center gap-2.5 rounded-full px-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
              aria-label="Learnyx Academy home"
            >
              <img
                src="/logo.svg"
                alt=""
                className="size-8 rounded-lg"
                loading="eager"
              />
              <span className="font-display text-lg font-semibold tracking-tight">
                Learnyx
              </span>
              <span className="hidden rounded-full border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-widest text-amber-300 sm:inline">
                ET 🇪🇹
              </span>
            </Link>

            {/* Desktop links (with optional mega panels) */}
            <div className="hidden items-center gap-0.5 md:flex">
              {links.map((link) => {
                const panel = megaLink(link);
                const isActive =
                  hoverKey === link.key || activeKey === link.key;
                return panel ? (
                  <MegaItem
                    key={link.key}
                    link={link}
                    panelId={`mega-panel-${link.key}`}
                    panel={megaPanels![panel.mega!]}
                    open={openMega === panel.mega}
                    active={isActive || openMega === panel.mega}
                    onToggle={() =>
                      setOpenMega((cur) =>
                        cur === panel.mega ? null : panel.mega!,
                      )
                    }
                    onOpen={() => openPanel(panel.mega!)}
                    onOpenWithFocus={() => openPanel(panel.mega!, true)}
                    onScheduleClose={scheduleClose}
                    onCancelClose={cancelClose}
                  >
                    {link.label}
                  </MegaItem>
                ) : (
                  <div
                    key={link.key}
                    className="relative"
                    onPointerEnter={() => setHoverKey(link.key)}
                    onPointerLeave={() => setHoverKey(null)}
                  >
                    {link.anchor ? (
                      <a
                        href={link.href}
                        className={cn(
                          "relative flex h-11 items-center rounded-full px-3.5 text-sm font-medium transition-colors",
                          isActive
                            ? "text-foreground"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {hoverKey === link.key && (
                          <motion.span
                            layoutId="cinematic-nav-highlight"
                            className="absolute inset-0 rounded-full border border-white/10 bg-white/[0.07]"
                            transition={{
                              type: "spring",
                              stiffness: 380,
                              damping: 32,
                            }}
                          />
                        )}
                        <span className="relative z-10">{link.label}</span>
                      </a>
                    ) : (
                      <Link
                        to={link.href}
                        className={cn(
                          "relative flex h-11 items-center rounded-full px-3.5 text-sm font-medium transition-colors",
                          isActive
                            ? "text-foreground"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {hoverKey === link.key && (
                          <motion.span
                            layoutId="cinematic-nav-highlight"
                            className="absolute inset-0 rounded-full border border-white/10 bg-white/[0.07]"
                            transition={{
                              type: "spring",
                              stiffness: 380,
                              damping: 32,
                            }}
                          />
                        )}
                        <span className="relative z-10">{link.label}</span>
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Controls */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <LanguageSwitcher variant="nav" />
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                onPointerDown={prefetchMobileMenu}
                aria-label={t("landing:nav.openMenu")}
                aria-haspopup="dialog"
                className="interactive-press inline-flex size-11 items-center justify-center rounded-full border border-border bg-white/[0.03] text-foreground md:hidden"
              >
                <Menu className="size-4" aria-hidden />
              </button>
              {/* Auth-aware CTA — hidden on tiny screens (it lives in the
                  mobile menu too), always visible from sm up. */}
              <Link
                to={ctaTo}
                className="cta-signature group hidden h-10 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-[0_8px_24px_-10px_var(--ring)] transition-[box-shadow,filter] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.97] sm:inline-flex"
              >
                {ctaLabel}
              </Link>
            </div>
          </motion.nav>
        </div>
      </motion.header>

      {/* ── Mobile full-screen menu — lazy chunk, prefetched on the
          first hamburger press so the open feels instant ─────────────── */}
      {menuOpen ? (
        <Suspense fallback={null}>
          <CinematicMobileMenu
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            links={links}
            ariaLabel={ariaLabel}
          />
        </Suspense>
      ) : null}
    </>
  );
}
