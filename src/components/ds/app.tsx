// ═══════════════════════════════════════════════════════════════════════
// MERIDIAN DESIGN SYSTEM — app-side primitives
//
// The building blocks every REBUILT logged-in page composes from. They are
// token-based (bg-card / border-border / text-muted-foreground …) so both
// themes are designed, never inverted, and they keep the Round-1 motion
// rules: transform/opacity only, reduced-motion safe.
//
//   PageHeader   — editorial page opener (eyebrow + Fraunces title + lede)
//   SectionCard  — glass panel with a labeled header row + action slot
//   StatCard     — honest stat tile (icon + label + value + sub)
//   EmptyState   — tasteful no-data block with one clear action
//   ChipToggle   — filter chip with optional count
//   SkeletonLine / SkeletonBlock — loading placeholders
//   ProgressBar  — thin token progress bar
// ═══════════════════════════════════════════════════════════════════════

import type { CSSProperties, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Eyebrow, Reveal } from "./index";

// ── PageHeader ──────────────────────────────────────────────────────────
// Every rebuilt app page opens with the same editorial rhythm: mono
// eyebrow, Fraunces display line, optional lede, optional right-aligned
// actions. Left-aligned (unlike the public marketing SectionHeading).
export function PageHeader({
  eyebrow,
  eyebrowIcon,
  eyebrowTone = "gold",
  title,
  lede,
  actions,
  className,
}: {
  eyebrow?: ReactNode;
  eyebrowIcon?: LucideIcon;
  eyebrowTone?: "gold" | "forest" | "terracotta" | "teal" | "plum";
  title: ReactNode;
  lede?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <Reveal className={cn("flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow ? (
          <Eyebrow icon={eyebrowIcon} tone={eyebrowTone}>
            {eyebrow}
          </Eyebrow>
        ) : null}
        <h1 className="hero-display mt-3 text-3xl sm:text-4xl">{title}</h1>
        {lede ? (
          <p className="type-body mt-2 max-w-2xl text-muted-foreground">{lede}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </Reveal>
  );
}

// ── SectionCard ─────────────────────────────────────────────────────────
// The standard content panel: glass material (designed per-theme), a small
// mono title with icon, and ONE action slot on the right.
export function SectionCard({
  title,
  icon: Icon,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  icon?: LucideIcon;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("glass-panel rounded-2xl", className)}>
      {title || actions ? (
        <header className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3 sm:px-5">
          <h2 className="type-caption flex items-center gap-2 font-bold uppercase tracking-[0.14em] text-muted-foreground">
            {Icon ? <Icon className="size-3.5 shrink-0 opacity-70" aria-hidden /> : null}
            <span className="min-w-0 truncate">{title}</span>
          </h2>
          {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn("p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

// ── StatCard ────────────────────────────────────────────────────────────
// Honest stat tile. `value` renders as-is (never invented); `sub` is the
// small context line; the whole card is one link when `to` is given.
export function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  tone = "gold",
  to,
  className,
}: {
  icon: LucideIcon;
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "gold" | "forest" | "terracotta" | "teal" | "plum";
  to?: string;
  className?: string;
}) {
  const tones = {
    gold: "text-amber-300 bg-amber-400/12",
    forest: "text-emerald-300 bg-emerald-400/12",
    terracotta: "text-rose-300 bg-rose-400/12",
    teal: "text-teal-300 bg-teal-400/12",
    plum: "text-violet-300 bg-violet-400/12",
  } as const;
  const inner = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="type-caption font-bold uppercase tracking-[0.14em] text-muted-foreground">
          {label}
        </span>
        <span className={cn("flex size-8 items-center justify-center rounded-xl", tones[tone])}>
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <div className="type-h2 mt-3 font-extrabold tracking-tight">{value}</div>
      {sub ? <div className="type-caption mt-1 text-muted-foreground">{sub}</div> : null}
    </>
  );
  const cls = cn(
    "interactive-press glass-panel block rounded-2xl p-4 sm:min-h-[8.5rem] sm:p-5",
    to && "cursor-pointer",
    className,
  );
  if (to) {
    return (
      <a href={to} className={cls}>
        {inner}
      </a>
    );
  }
  return <div className={cls}>{inner}</div>;
}

// ── EmptyState ──────────────────────────────────────────────────────────
// Tasteful no-data block: icon in a soft tile, one-line title, one-line
// body, at most ONE action. Never invents data.
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  className,
}: {
  icon: LucideIcon;
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 px-6 py-10 text-center", className)}>
      <div className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <Icon className="size-5" aria-hidden />
      </div>
      <p className="type-h3 font-semibold text-foreground">{title}</p>
      {body ? <p className="type-body max-w-sm text-muted-foreground">{body}</p> : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

// ── ChipToggle ──────────────────────────────────────────────────────────
// Filter chip with optional count badge. 44px-friendly hit area on mobile.
export function ChipToggle({
  active,
  onClick,
  children,
  count,
  className,
  ariaLabel,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  count?: number;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={ariaLabel}
      className={cn(
        "interactive-press inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors sm:min-h-8",
        active
          ? "border-amber-400/40 bg-amber-400/15 text-amber-300"
          : "border-border bg-card text-muted-foreground hover:border-amber-400/30 hover:text-foreground",
        className,
      )}
    >
      <span className="min-w-0 truncate">{children}</span>
      {typeof count === "number" ? (
        <span
          className={cn(
            "rounded px-1 font-mono text-[9px] font-bold",
            active ? "bg-amber-400/20 text-amber-300" : "bg-muted text-muted-foreground",
          )}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}

// ── Skeletons ───────────────────────────────────────────────────────────
export function SkeletonLine({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-muted", className)} />;
}

export function SkeletonBlock({ className }: { className?: string }) {
  return (
    <div className={cn("glass-panel animate-pulse rounded-2xl", className)} aria-hidden />
  );
}

// ── ProgressBar ─────────────────────────────────────────────────────────
export function ProgressBar({
  value,
  tone = "gold",
  className,
  style,
}: {
  /** 0–100 */
  value: number;
  tone?: "gold" | "forest" | "teal";
  className?: string;
  style?: CSSProperties;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const toneCls = {
    gold: "bg-amber-400",
    forest: "bg-emerald-400",
    teal: "bg-teal-400",
  } as const;
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}
      style={style}
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-700", toneCls[tone])}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
