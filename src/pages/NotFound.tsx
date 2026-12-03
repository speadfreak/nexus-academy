// 404 — catch-all NotFound page (frontend-rebuild rebuild).
//
// Designed, honest 404: Fraunces display numeral over the Meskel
// signature backdrop, one clear primary action (home) and quick links to
// the three places a lost student probably meant to go (library, tutor,
// coverage). No fake "search results", no invented content.
//
// NOTE: this component is also rendered by /partner/:secretToken (invalid
// token) and /:code (non-plausible affiliate code) — it must stay fully
// self-contained (own background, no shared layout chrome) so those
// pages look exactly like any other 404.

import { motion } from "framer-motion";
import { BookOpen, Compass, Home, MessageSquareText, SearchX } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { GhostCTA, SignatureCTA, SignatureBackdrop } from "@/components/ds";

const QUICK_LINKS = [
  { to: "/library", icon: BookOpen, key: "library", default: "Library" },
  { to: "/tutor", icon: MessageSquareText, key: "tutor", default: "AI Tutor" },
  { to: "/coverage", icon: Compass, key: "coverage", default: "Coverage" },
] as const;

export default function NotFound() {
  const { t } = useTranslation(["pages"]);
  const tx = (key: string, defaultValue: string) =>
    t(`pages:notFound.${key}`, { defaultValue }) as string;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="relative flex min-h-screen flex-col overflow-hidden bg-background"
    >
      {/* Signature backdrop — Meskel lattice + grain + aurora */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <SignatureBackdrop variant="hero" />
      </div>

      <div className="relative flex flex-1 flex-col items-center justify-center px-4 py-24 text-center">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center"
        >
          {/* Eyebrow */}
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/[0.06] px-3 py-1 text-amber-300">
            <SearchX className="size-3.5" aria-hidden />
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em]">
              {tx("eyebrow", "Error 404")}
            </span>
          </span>

          {/* The numeral — editorial Fraunces display */}
          <h1 className="hero-display mt-8 text-[6rem] leading-[0.95] tracking-tight sm:text-[9rem]">
            <span className="text-gradient">404</span>
          </h1>
          <p className="hero-display mt-2 text-2xl sm:text-3xl">{tx("title", "Page not found")}</p>
          <p className="mt-4 max-w-md text-balance text-base leading-relaxed text-muted-foreground">
            {tx(
              "body",
              "The page you're looking for doesn't exist in this library.",
            )}
          </p>

          {/* Actions — one primary, quiet secondaries */}
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <SignatureCTA to="/">
              <Home className="size-4" aria-hidden />
              {tx("homeCta", "Back to Learnyx Academy ET 🇪🇹")}
            </SignatureCTA>
            {QUICK_LINKS.map((l) => (
              <GhostCTA key={l.key} to={l.to} size="md">
                <l.icon className="size-4" aria-hidden />
                {tx(l.key, l.default)}
              </GhostCTA>
            ))}
          </div>
        </motion.div>

        {/* Quiet footer note — honest, no fake suggestions */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4, duration: 0.6 }}
          className="mt-14 text-xs text-muted-foreground/60"
        >
          {tx("footerNote", "Learnyx Academy ET 🇪🇹 — The exam room shouldn't be a surprise.")}
        </motion.p>
      </div>

      {/* Invisible but real link for keyboard users arriving from /:code */}
      <Link to="/" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4">
        {tx("homeCta", "Back to Learnyx Academy ET 🇪🇹")}
      </Link>
    </motion.div>
  );
}
