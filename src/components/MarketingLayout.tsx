// ═══════════════════════════════════════════════════════════════════════
// MarketingLayout — MERIDIAN site chrome for all marketing pages
// (About, FAQ, Tools, Contact, Pricing, Audiences, ForSchools, SchoolSetup).
//
// REBUILT in frontend-rebuild: the old layout was a bare scaffold; this
// one gives every marketing page the full site chrome — sticky nav
// (transparent → solid on scroll, theme toggle, language switcher,
// auth-aware CTA), the Meskel signature backdrop, and the full footer
// (sitemap, languages, Telegram, legal, developer credit).
//
// PROPS ARE 100% BACK-COMPATIBLE with the old scaffold.
// ═══════════════════════════════════════════════════════════════════════

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  type LucideIcon,
  Moon,
  Sun,
  ExternalLink,
} from "lucide-react";
import { Link } from "react-router";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { Eyebrow, GhostCTA, SignatureCTA } from "@/components/ds";
import { useTheme } from "@/components/theme-provider";
import { useAuth } from "@/hooks/use-auth";

interface MarketingLayoutProps {
  /** Small uppercase label above the title (e.g. "About", "FAQ"). */
  eyebrow: string;
  /** Icon for the eyebrow chip. */
  eyebrowIcon?: LucideIcon;
  /** The page's H1 — can include gradient spans for visual interest. */
  title: React.ReactNode;
  /** Subtitle paragraph below the title. */
  subtitle?: string;
  /** Page content — rendered inside the standard content container. */
  children: React.ReactNode;
  /** Optional eyebrow accent color — defaults to gold (the brand gold). */
  eyebrowColor?: "amber" | "sky" | "emerald" | "rose" | "violet";
}

const COLOR_MAP = {
  amber: "gold",
  sky: "teal",
  emerald: "forest",
  rose: "terracotta",
  violet: "plum",
} as const;

// ── Nav ─────────────────────────────────────────────────────────────────
function MarketingNav() {
  const [solid, setSolid] = useState(false);
  const { theme, setTheme } = useTheme();
  const { isLoading, isAuthenticated } = useAuth();
  const authed = !isLoading && isAuthenticated;

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,box-shadow] duration-300 ${
        solid
          ? "border-b border-border/80 bg-background/80 shadow-[0_1px_24px_-8px_rgb(0_0_0/0.12)] backdrop-blur-xl"
          : "border-b border-transparent bg-transparent"
      }`}
    >
      <nav
        aria-label="Site"
        className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6"
      >
        <Link
          to="/"
          className="flex items-center gap-2.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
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

        <div className="flex items-center gap-1.5 sm:gap-2">
          <Link
            to="/pricing"
            className="hidden rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground md:inline-flex"
          >
            Pricing
          </Link>
          <Link
            to="/about"
            className="hidden rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground md:inline-flex"
          >
            About
          </Link>
          <Link
            to="/faq"
            className="hidden rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground md:inline-flex"
          >
            FAQ
          </Link>
          <LanguageSwitcher variant="nav" />
          <button
            type="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="interactive-press inline-flex size-9 items-center justify-center rounded-full border border-border bg-white/[0.03] text-muted-foreground transition-colors hover:text-foreground"
          >
            {theme === "dark" ? (
              <Sun className="size-4" aria-hidden />
            ) : (
              <Moon className="size-4" aria-hidden />
            )}
          </button>
          <Button asChild size="sm" className="rounded-full">
            <Link to={authed ? "/dashboard" : "/auth?returnTo=%2Fdashboard"}>
              {authed ? "Open app" : "Start free"}
            </Link>
          </Button>
        </div>
      </nav>
    </header>
  );
}

// ── Footer ──────────────────────────────────────────────────────────────
export function SiteFooter() {
  const cols = [
    {
      title: "Product",
      links: [
        { label: "Tools", to: "/tools" },
        { label: "Pricing", to: "/pricing" },
        { label: "Coverage", to: "/coverage" },
        { label: "Library", to: "/library" },
      ],
    },
    {
      title: "Who it's for",
      links: [
        { label: "Students", to: "/for-students" },
        { label: "Teachers", to: "/for-teachers" },
        { label: "Parents", to: "/for-parents" },
        { label: "Schools", to: "/for-schools" },
      ],
    },
    {
      title: "Company",
      links: [
        { label: "About", to: "/about" },
        { label: "FAQ", to: "/faq" },
        { label: "Contact", to: "/contact" },
        { label: "Terms", to: "/terms" },
        { label: "Privacy", to: "/privacy" },
      ],
    },
  ];

  return (
    <footer className="footer-gradient-line relative mt-24 border-t border-border/70">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          {/* Brand + signature */}
          <div className="flex flex-col gap-4">
            <Link to="/" className="flex items-center gap-2.5">
              <img src="/logo.svg" alt="" className="size-9 rounded-lg" />
              <div>
                <div className="font-display text-lg font-semibold leading-none">
                  Learnyx Academy
                </div>
                <div className="mt-1 font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-muted-foreground">
                  Ethiopia · Grade 9–12 · EHEEE
                </div>
              </div>
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              The exam room shouldn't be a surprise. Every textbook, every
              past paper, one AI tutor — built in Addis Ababa.
            </p>
            <div className="footer-dev-glow inline-flex w-fit items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/[0.07] px-3 py-1.5">
              <span className="footer-shimmer font-semibold text-amber-300">
                Built by Joseph James
              </span>
            </div>
          </div>

          {/* Sitemap */}
          {cols.map((col) => (
            <nav key={col.title} aria-label={col.title} className="flex flex-col gap-2.5">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                {col.title}
              </h3>
              {col.links.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  className="w-fit text-sm text-foreground/70 transition-colors hover:text-foreground"
                >
                  {l.label}
                </Link>
              ))}
            </nav>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-border/60 pt-6 sm:flex-row">
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} Learnyx Academy ET 🇪🇹 · Developed by
            Joseph James · Not affiliated with the Ministry of Education
          </p>
          <a
            href="https://t.me/learnyx"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Telegram <ExternalLink className="size-3" aria-hidden />
          </a>
        </div>
      </div>
    </footer>
  );
}

export function MarketingLayout({
  eyebrow,
  eyebrowIcon: EyebrowIcon,
  title,
  subtitle,
  children,
  eyebrowColor = "amber",
}: MarketingLayoutProps) {
  const tone = COLOR_MAP[eyebrowColor];
  return (
    <div className="relative min-h-screen">
      <MarketingNav />

      {/* Signature backdrop — Meskel lattice + grain + aurora */}
      <div aria-hidden className="pattern-meskel grain pointer-events-none fixed inset-0 overflow-hidden">
        <div className="aurora-orb aurora-orb-1" />
        <div className="aurora-orb aurora-orb-4" />
      </div>

      <div className="relative mx-auto max-w-3xl px-4 pb-10 pt-28 sm:px-6 sm:pt-32">
        {/* Hero */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <Eyebrow icon={EyebrowIcon} tone={tone}>
            {eyebrow}
          </Eyebrow>
          <h1 className="hero-display mt-5 text-4xl sm:text-5xl">{title}</h1>
          {subtitle && (
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {subtitle}
            </p>
          )}
        </motion.div>

        {/* Content */}
        <div className="mt-12 flex flex-col gap-6">{children}</div>

        {/* Bottom CTA — standard across all marketing pages */}
        <div className="mt-14 flex flex-col items-center gap-4 rounded-3xl border border-border/80 bg-white/[0.03] p-8 text-center">
          <p className="hero-display text-2xl">Ready to dive in?</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Start studying free — no credit card, no trial timer pressure.
          </p>
          <div className="mt-1 flex flex-wrap justify-center gap-3">
            <SignatureCTA to="/auth?returnTo=%2Fdashboard">
              Start studying free
            </SignatureCTA>
            <GhostCTA to="/library">Explore the library</GhostCTA>
          </div>
        </div>
      </div>

      <SiteFooter />
    </div>
  );
}
