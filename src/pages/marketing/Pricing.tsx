// Pricing page — clear, honest breakdown of free vs premium.
//
// Reuses the REAL gating logic/pricing data already built — reads
// PREMIUM_PRICE_ETB etc. from the configKeys table via the existing
// convex queries. Does NOT hardcode numbers that could drift from
// reality.
//
// MERIDIAN upgrade (frontend-rebuild round 2): Fraunces price display,
// Reveal scroll reveals, a gold-guarded premium card, and an honest
// refunds/issues note (consistent with the frozen Terms: payments are
// manual TeleBirr / M-Pesa transfers, issues handled case-by-case).
// Pricing copy and the live-config disclaimer are unchanged.

import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";
import { Check, Sparkles, X } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { MarketingLayout } from "@/components/MarketingLayout";
import { Eyebrow, GhostCTA, Reveal, SignatureCTA } from "@/components/ds";

const FREE_FEATURES = [
  { text: "Full textbook + past exam library", included: true },
  { text: "15 AI tutor messages per day", included: true },
  { text: "Weekly quizzes per subject", included: true },
  { text: "Unlimited flashcard decks", included: true },
  { text: "Study group access", included: true },
  { text: "Unlimited AI tutor messages", included: false },
  { text: "Full-length mock exams with scoring", included: false },
  { text: "Aptitude Hub (SAT-style reasoning)", included: false },
];

const PREMIUM_FEATURES = [
  { text: "Everything in Free, plus:", included: true, isHeader: true },
  { text: "Unlimited AI tutor messages", included: true },
  { text: "Full-length mock exams with instant scoring", included: true },
  { text: "Aptitude Hub (SAT-style reasoning)", included: true },
  { text: "Longer AI responses + context retention", included: true },
  { text: "Priority support", included: true },
];

export default function PricingPage() {
  const { t } = useTranslation(["pages"]);
  const tx = (key: string, defaultValue: string) =>
    t(`pages:pricing.${key}`, { defaultValue }) as string;

  // CONTRACT: live pricing from the configKeys table — admin-managed.
  // Same four queries as before, unchanged.
  const price1mo = useQuery(api.configKeys.getKeyValue, { key: "PREMIUM_PRICE_ETB" });
  const price3mo = useQuery(api.configKeys.getKeyValue, { key: "PREMIUM_PRICE_3MO" });
  const price6mo = useQuery(api.configKeys.getKeyValue, { key: "PREMIUM_PRICE_6MO" });
  const price12mo = useQuery(api.configKeys.getKeyValue, { key: "PREMIUM_PRICE_12MO" });

  const fmt = (val: { value: string | null } | undefined, fallback: string): string => {
    if (val === undefined) return "…"; // loading
    if (val.value === null) return fallback;
    return `ETB ${val.value}`;
  };

  const monthly = fmt(price1mo, "ETB 199");
  const three = fmt(price3mo, monthly);
  const six = fmt(price6mo, monthly);
  const twelve = fmt(price12mo, monthly);

  return (
    <MarketingLayout
      eyebrow="Pricing"
      eyebrowIcon={Sparkles}
      title={<>Honest pricing. <span className="text-gradient">Free forever</span> tier.</>}
      subtitle="No credit card required for free. Manual payment via TeleBirr or M-Pesa for premium — no auto-renewal."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {/* Free tier */}
        <Reveal>
          <div className="glass-panel flex h-full flex-col rounded-2xl p-5 sm:p-7">
            <Eyebrow tone="forest">Free</Eyebrow>
            <p className="mt-3 flex items-baseline gap-2">
              <span className="hero-display text-4xl tracking-tight">ETB 0</span>
              <span className="text-xs text-muted-foreground">forever</span>
            </p>
            <p className="mt-3 text-sm font-semibold">Everything you need to start.</p>
            <ul className="mt-4 flex-1 space-y-2">
              {FREE_FEATURES.map((f) => (
                <li key={f.text} className="flex items-start gap-2 text-sm">
                  {f.included ? (
                    <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden />
                  ) : (
                    <X className="mt-0.5 size-4 shrink-0 text-muted-foreground/40" aria-hidden />
                  )}
                  <span className={f.included ? "text-foreground" : "text-muted-foreground/60 line-through"}>
                    {f.text}
                  </span>
                </li>
              ))}
            </ul>
            <GhostCTA to="/auth?returnTo=%2Fdashboard" className="mt-5 w-full">
              Start free
            </GhostCTA>
          </div>
        </Reveal>

        {/* Premium tier */}
        <Reveal delay={60}>
          <div className="glass-panel relative flex h-full flex-col rounded-2xl border-amber-400/30 p-5 sm:p-7">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-amber-400 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-black">
              Most popular
            </div>
            <Eyebrow>Premium</Eyebrow>
            <p className="mt-3 flex items-baseline gap-2">
              <span className="hero-display text-4xl tracking-tight">{monthly}</span>
              <span className="text-xs text-muted-foreground">/ month</span>
            </p>
            <p className="mt-3 text-sm font-semibold">For students ready to commit.</p>
            <ul className="mt-4 flex-1 space-y-2">
              {PREMIUM_FEATURES.map((f) => (
                <li
                  key={f.text}
                  className={
                    f.isHeader
                      ? "text-xs font-bold uppercase tracking-wider text-amber-300"
                      : "flex items-start gap-2 text-sm"
                  }
                >
                  {!f.isHeader && (
                    <Check className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden />
                  )}
                  <span>{f.text}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 rounded-xl border border-border/70 bg-transparent p-3 text-xs">
              <p className="font-semibold">Bundle options (manual payment):</p>
              <ul className="mt-1 space-y-0.5 font-mono text-muted-foreground">
                <li>3 months — {three}</li>
                <li>6 months — {six}</li>
                <li>12 months — {twelve}</li>
              </ul>
            </div>
            <SignatureCTA to="/upgrade" className="mt-5 w-full">
              Choose a plan
            </SignatureCTA>
          </div>
        </Reveal>
      </div>

      {/* Honest refunds/issues note — mirrors the frozen Terms + FAQ copy */}
      <Reveal delay={40}>
        <div className="glass-panel flex items-start gap-3 rounded-2xl border-emerald-400/20 bg-emerald-400/[0.03] p-4 sm:p-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground">{tx("refundTitle", "Payment issues, handled fairly:")} </span>
            {tx(
              "refundBody",
              "Payments are one-time manual transfers — no subscription to cancel. If premium isn't working for you, report the issue through Contact within 7 days of activation and we'll work with you to fix it, extend your access, or arrange a refund where appropriate (see the Terms).",
            )}
          </p>
        </div>
      </Reveal>

      <p className="px-2 text-center text-[11px] text-muted-foreground">
        Prices and durations are managed live by the admin and shown on the
        /upgrade page. This page is a summary — for the exact current pricing,
        visit <Link to="/upgrade" className="underline">/upgrade</Link>.
      </p>
    </MarketingLayout>
  );
}
