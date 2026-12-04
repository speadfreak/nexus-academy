// ═══════════════════════════════════════════════════════════════════════
// CinematicMobileMenu — the full-screen mobile menu of the CinematicNav.
//
// SEPARATE MODULE ON PURPOSE: it is the only part of the public nav that
// needs Radix Dialog, and it is rendered at most once per session. The
// nav lazy-loads this chunk on the first pointerdown of the hamburger
// (prefetch) / first open, keeping the Landing boot chunk lean — the
// mobile-menu machinery (~10 KB incl. Radix Dialog) never lands in the
// critical LCP path of the homepage.
//
// Full keyboard + screen-reader support comes from Radix Dialog: focus
// containment, Escape to close, scroll lock, aria-modal wiring.
// ═══════════════════════════════════════════════════════════════════════

import { motion } from "framer-motion";
import { Moon, Sun, X } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useTheme } from "@/components/theme-provider";
import { useAuth } from "@/hooks/use-auth";
import type { CinematicNavLink } from "@/components/marketing/CinematicNav";

const EASE = [0.16, 1, 0.3, 1] as const;

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="interactive-press relative inline-flex size-10 items-center justify-center overflow-hidden rounded-full border border-border bg-white/[0.03] text-muted-foreground transition-colors hover:text-foreground"
    >
      <motion.span
        key={theme}
        initial={{ rotate: -80, opacity: 0, scale: 0.55 }}
        animate={{ rotate: 0, opacity: 1, scale: 1 }}
        transition={{ duration: 0.28, ease: EASE }}
        className="inline-flex"
      >
        {dark ? (
          <Sun className="size-4" aria-hidden />
        ) : (
          <Moon className="size-4" aria-hidden />
        )}
      </motion.span>
    </button>
  );
}

export default function CinematicMobileMenu({
  open,
  onClose,
  links,
  ariaLabel = "Main",
}: {
  open: boolean;
  onClose: () => void;
  links: CinematicNavLink[];
  ariaLabel?: string;
}) {
  const { t } = useTranslation(["landing"]);
  const { isLoading, isAuthenticated } = useAuth();
  const authed = !isLoading && isAuthenticated;

  const ctaLabel = authed
    ? t("landing:nav.openApp")
    : t("landing:nav.getStarted");
  const ctaTo = authed ? "/dashboard" : "/auth?returnTo=%2Fdashboard";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogPortal>
        <DialogOverlay className="z-[70] bg-background/80 backdrop-blur-2xl" />
        <DialogContent
          showCloseButton={false}
          className="left-0 top-0 z-[80] h-[100dvh] max-w-none translate-x-0 translate-y-0 gap-0 overflow-y-auto rounded-none border-0 bg-background/95 p-0 backdrop-blur-2xl data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 sm:rounded-none"
          aria-describedby={undefined}
        >
          <DialogTitle className="sr-only">
            {t("landing:nav.openMenu")}
          </DialogTitle>

          <div className="flex min-h-[100dvh] flex-col pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)]">
            {/* Menu header */}
            <div className="flex h-16 shrink-0 items-center justify-between px-4">
              <span className="flex items-center gap-2.5">
                <img src="/logo.svg" alt="" className="size-8 rounded-lg" />
                <span className="font-display text-lg font-semibold">
                  Learnyx
                </span>
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label={t("landing:nav.closeMenu")}
                className="interactive-press inline-flex size-11 items-center justify-center rounded-full border border-border"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            {/* Staggered links — 44px+ rows */}
            <nav aria-label={ariaLabel} className="flex flex-1 flex-col px-6 pt-6">
              {links.map((l, i) => {
                const inner = (
                  <motion.span
                    initial={{ opacity: 0, y: 22 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: 0.05 + i * 0.06,
                      duration: 0.4,
                      ease: EASE,
                    }}
                    className="flex min-h-11 items-center justify-between border-b border-border/40 py-3 font-display text-[2rem] font-semibold leading-tight"
                  >
                    {l.label}
                    <span
                      aria-hidden
                      className="font-mono text-[10px] font-bold tracking-widest text-muted-foreground"
                    >
                      0{i + 1}
                    </span>
                  </motion.span>
                );
                return l.anchor ? (
                  <a
                    key={l.key}
                    href={l.href}
                    onClick={onClose}
                    className="block"
                  >
                    {inner}
                  </a>
                ) : (
                  <Link
                    key={l.key}
                    to={l.href}
                    onClick={onClose}
                    className="block"
                  >
                    {inner}
                  </Link>
                );
              })}
            </nav>

            {/* Controls + pinned CTA (safe-area inset) */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                delay: 0.05 + links.length * 0.06,
                duration: 0.4,
                ease: EASE,
              }}
              className="mt-auto flex flex-col gap-3 px-6 pt-8"
            >
              <div className="flex items-center justify-center gap-3 rounded-2xl border border-border/60 bg-white/[0.03] p-2.5">
                <LanguageSwitcher variant="nav" />
                <ThemeToggle />
              </div>
              <Link
                to={ctaTo}
                onClick={onClose}
                className="cta-signature group flex min-h-12 w-full items-center justify-center rounded-full bg-primary text-base font-semibold text-primary-foreground active:scale-[0.97]"
              >
                {ctaLabel}
              </Link>
              {!authed ? (
                <Link
                  to="/auth"
                  onClick={onClose}
                  className="flex min-h-11 w-full items-center justify-center rounded-full border border-border bg-white/[0.03] text-sm font-semibold text-foreground active:scale-[0.97]"
                >
                  {t("landing:nav.signIn")}
                </Link>
              ) : null}
            </motion.div>
          </div>
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}
