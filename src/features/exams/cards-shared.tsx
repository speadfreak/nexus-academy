// ═══════════════════════════════════════════════════════════════════════
// CARDS SHARED — primitives for the flashcard-family rebuilds
// (FlashcardsLab, StudyCardsDesk). Wave 3-b, MERIDIAN design system.
//
// Motion rules (docs/DESIGN_SYSTEM.md §5):
//   • The 3D card flip animates TRANSFORM ONLY (rotateY) — never layout
//     properties — and collapses to an instant swap under
//     prefers-reduced-motion / html.reduce-motion.
//   • Everything else rides the shared .interactive-press / .reveal
//     primitives, which the CSS layer already disables for reduced motion.
// ═══════════════════════════════════════════════════════════════════════

import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AiText } from "@/components/math";
import { cn } from "@/lib/utils";

// ── usePrefersReducedMotion ─────────────────────────────────────────────
// Small subscription-free matcher (re-render only when the OS setting
// actually changes). The html.reduce-motion class is handled globally by
// the CSS layer; this hook covers JS-driven transitions like the flip.
let cachedMedia: MediaQueryList | null = null;
function reducedMotionQuery(): MediaQueryList | null {
  if (typeof window === "undefined") return null;
  if (!cachedMedia) cachedMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
  return cachedMedia;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => reducedMotionQuery()?.matches ?? false);
  useEffect(() => {
    const mq = reducedMotionQuery();
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

// ── FlipCard ────────────────────────────────────────────────────────────
// Transform-only card flip. Two absolutely-positioned faces inside a
// preserve-3d plane; backfaceVisibility hides the reverse of each face.
// Under reduced motion the transition is removed entirely (instant swap)
// while the review loop stays fully functional.
export function FlipCard({
  flipped,
  onFlip,
  frontLabel,
  front,
  back,
  frontHint,
  className,
  duration = 480,
}: {
  /** Which face is showing right now. */
  flipped: boolean;
  /** Tap target — flipping is the only interaction on the card body. */
  onFlip: () => void;
  /** Mono kicker on the front face (e.g. "QUESTION"). */
  frontLabel: string;
  /** Face content — typeset through the shared math renderer. */
  front: string;
  /** Face content — typeset through the shared math renderer. */
  back: string;
  /** Small caption under the front face ("tap to flip"). */
  frontHint?: string;
  className?: string;
  /** Flip duration in ms (ignored under reduced motion). */
  duration?: number;
}) {
  const reduced = usePrefersReducedMotion();
  const { t } = useTranslation("flashcards");
  return (
    <button
      type="button"
      onClick={onFlip}
      aria-label={t("flip", { defaultValue: "Flip" })}
      className={cn(
        "interactive-press group relative block h-64 w-full cursor-pointer rounded-2xl sm:h-72 [perspective:1200px]",
        className,
      )}
    >
      <div
        className="absolute inset-0 rounded-2xl [transform-style:preserve-3d]"
        style={{
          transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
          transition: reduced ? "none" : `transform ${duration}ms cubic-bezier(0.4, 0, 0.2, 1)`,
        }}
      >
        {/* Front */}
        <div
          className="glass-panel absolute inset-0 flex flex-col items-center justify-center overflow-hidden rounded-2xl p-6 sm:p-8"
          style={{ backfaceVisibility: "hidden" }}
        >
          <p className="type-mono mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
            {frontLabel}
          </p>
          <div className="min-w-0 max-w-full text-center [&_.lyx-md]:text-left">
            <AiText text={front} className="type-body-lg leading-7" />
          </div>
          {frontHint ? (
            <p className="type-caption mt-4 text-muted-foreground/70">{frontHint}</p>
          ) : null}
        </div>
        {/* Back */}
        <div
          className="glass-panel absolute inset-0 flex flex-col items-center justify-center overflow-hidden rounded-2xl p-6 sm:p-8"
          style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
        >
          <p className="type-mono mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
            {t("lab.answerKicker", { defaultValue: "ANSWER" })}
          </p>
          <div className="min-w-0 max-w-full text-center [&_.lyx-md]:text-left">
            <AiText text={back} className="type-body-lg leading-7" />
          </div>
        </div>
      </div>
    </button>
  );
}

// ── MiniStat ────────────────────────────────────────────────────────────
// Compact stat tile for header strips. Renders the real value only —
// never invents data.
export function MiniStat({
  label,
  value,
  icon,
  tone = "gold",
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  tone?: "gold" | "forest" | "teal" | "plum" | "terracotta";
}) {
  const tones = {
    gold: "text-amber-300",
    forest: "text-emerald-300",
    teal: "text-teal-300",
    plum: "text-violet-300",
    terracotta: "text-rose-300",
  } as const;
  return (
    <div className="glass-panel flex items-center gap-3 rounded-2xl p-3.5">
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.04]", tones[tone])}>
        {icon}
      </span>
      <div className="min-w-0">
        <p className={cn("type-h3 font-extrabold leading-none tracking-tight", tones[tone])}>{value}</p>
        <p className="type-caption mt-1 truncate text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

// ── Spinner ─────────────────────────────────────────────────────────────
// Standard inline loading spinner (reduced-motion safe: the global CSS
// layer collapses animations).
export function Spinner({ className, tone = "border-primary/30 border-t-primary" }: { className?: string; tone?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn("size-5 animate-spin rounded-full border-2", tone, className)}
    />
  );
}

// ── SessionComplete ─────────────────────────────────────────────────────
// Shared end-of-session panel for study / exam-attack / cram rounds.
export function SessionComplete({
  icon,
  title,
  body,
  stats,
  actions,
  tone = "gold",
}: {
  icon: ReactNode;
  title: ReactNode;
  body?: ReactNode;
  stats?: ReactNode;
  actions?: ReactNode;
  tone?: "gold" | "rose" | "emerald";
}) {
  const tones = {
    gold: "bg-amber-400/10 text-amber-300 shadow-lg shadow-amber-400/20",
    rose: "bg-rose-400/10 text-rose-300 shadow-lg shadow-rose-400/20",
    emerald: "bg-emerald-400/10 text-emerald-300 shadow-lg shadow-emerald-400/20",
  } as const;
  return (
    <div className="glass-panel relative flex flex-col items-center overflow-hidden rounded-2xl p-10 text-center">
      <div
        className={cn(
          "pointer-events-none absolute -top-20 left-1/2 size-48 -translate-x-1/2 rounded-full blur-[60px]",
          tone === "rose" ? "bg-rose-400/15" : tone === "emerald" ? "bg-emerald-400/15" : "bg-amber-400/15",
        )}
        aria-hidden
      />
      <div className={cn("relative flex size-16 items-center justify-center rounded-2xl", tones[tone])}>{icon}</div>
      <h2 className="type-h1 relative mt-5">{title}</h2>
      {body ? <p className="type-body relative mt-1 max-w-md text-muted-foreground">{body}</p> : null}
      {stats ? <div className="relative mt-4 flex flex-wrap justify-center gap-8">{stats}</div> : null}
      {actions ? <div className="relative mt-6 flex flex-wrap justify-center gap-3">{actions}</div> : null}
    </div>
  );
}
