// ═══════════════════════════════════════════════════════════════════════
// MERIDIAN DESIGN SYSTEM — Learnyx Academy ET 🇪🇹 frontend-rebuild
//
// The shared primitive layer for the new identity: editorial display
// type, the Meskel lattice motif, film grain, scroll reveals, magnetic
// CTAs, section headings and the signature buttons.
//
// RULES (docs/DESIGN_SYSTEM.md):
//   • Transform/opacity only — never animate layout properties.
//   • Every motion primitive is disabled under prefers-reduced-motion
//     and html.reduce-motion (the CSS layer handles the visual side).
//   • One obvious primary action per section.
//   • Light is the default theme; both modes must feel designed.
// ═══════════════════════════════════════════════════════════════════════

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";

// ── Reveal ──────────────────────────────────────────────────────────────
// IntersectionObserver-driven scroll reveal. Adds .is-revealed once the
// element enters the viewport; the .reveal CSS class does the actual
// animation (opacity+transform, 0.7s, expo-out). No re-observation after
// reveal — a one-way latch keeps IntersectionObserver work minimal.
export function Reveal({
  children,
  className,
  delay = 0,
  as: Tag = "div",
  once = true,
}: {
  children: ReactNode;
  className?: string;
  /** Stagger delay in ms. */
  delay?: number;
  /** Rendered element tag. */
  as?: "div" | "section" | "span" | "li";
  /** Re-animate on every entry? Default false (one-way latch). */
  once?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Reduced motion: reveal immediately, skip the observer entirely.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setRevealed(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            if (once) io.disconnect();
          } else if (!once) {
            setRevealed(false);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [once]);

  return (
    <Tag
      // Cast: Tag is one of four intrinsic element names.
      ref={ref as never}
      className={cn("reveal", revealed && "is-revealed", className)}
      style={{ "--reveal-delay": `${delay}ms` } as CSSProperties}
    >
      {children}
    </Tag>
  );
}

// ── Eyebrow ─────────────────────────────────────────────────────────────
// The small mono uppercase label that introduces every section.
export function Eyebrow({
  icon: Icon,
  children,
  tone = "gold",
  className,
}: {
  icon?: LucideIcon;
  children: ReactNode;
  tone?: "gold" | "forest" | "terracotta" | "teal" | "plum";
  className?: string;
}) {
  const tones = {
    gold: "text-amber-300 border-amber-400/25 bg-amber-400/[0.06]",
    forest: "text-emerald-300 border-emerald-400/25 bg-emerald-400/[0.06]",
    terracotta: "text-rose-300 border-rose-400/25 bg-rose-400/[0.06]",
    teal: "text-teal-300 border-teal-400/25 bg-teal-400/[0.06]",
    plum: "text-violet-300 border-violet-400/25 bg-violet-400/[0.06]",
  } as const;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1",
        tones[tone],
        className,
      )}
    >
      {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
      <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em]">
        {children}
      </span>
    </span>
  );
}

// ── SectionHeading ──────────────────────────────────────────────────────
// Editorial section header: eyebrow + Fraunces display line + lede.
export function SectionHeading({
  eyebrow,
  eyebrowIcon,
  eyebrowTone = "gold",
  title,
  lede,
  align = "center",
  className,
}: {
  eyebrow?: string;
  eyebrowIcon?: LucideIcon;
  eyebrowTone?: "gold" | "forest" | "terracotta" | "teal" | "plum";
  title: ReactNode;
  lede?: ReactNode;
  align?: "center" | "start";
  className?: string;
}) {
  return (
    <Reveal
      className={cn(
        "flex flex-col gap-4",
        align === "center" ? "items-center text-center" : "items-start text-left",
        className,
      )}
    >
      {eyebrow ? (
        <Eyebrow icon={eyebrowIcon} tone={eyebrowTone}>
          {eyebrow}
        </Eyebrow>
      ) : null}
      <h2 className="hero-display max-w-3xl text-3xl sm:text-4xl md:text-[2.75rem]">
        {title}
      </h2>
      {lede ? (
        <p
          className={cn(
            "max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg",
            align === "center" && "mx-auto",
          )}
        >
          {lede}
        </p>
      ) : null}
    </Reveal>
  );
}

// ── SignatureCTA ────────────────────────────────────────────────────────
// THE primary action. Forest-on-paper in light, gold-on-moss in dark, with
// the cinematic shine sweep (.cta-signature). Desktop-only magnetic pull
// (translate up to 3px toward the cursor) — dead-simple impl via
// pointermove + transform; disabled on touch and reduced motion.
export function SignatureCTA({
  to,
  children,
  size = "lg",
  className,
  arrow = true,
  onClick,
}: {
  to?: string;
  children: ReactNode;
  size?: "md" | "lg";
  className?: string;
  arrow?: boolean;
  onClick?: () => void;
}) {
  const ref = useRef<HTMLAnchorElement | HTMLButtonElement | null>(null);
  const [magnetic, setMagnetic] = useState(false);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setMagnetic(true);
  }, []);

  const onMove = (e: React.PointerEvent) => {
    if (!magnetic || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const dx = ((e.clientX - (r.left + r.width / 2)) / r.width) * 6;
    const dy = ((e.clientY - (r.top + r.height / 2)) / r.height) * 6;
    ref.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const onLeave = () => {
    if (ref.current) ref.current.style.transform = "";
  };

  const cls = cn(
    "cta-signature group inline-flex items-center justify-center gap-2 rounded-full bg-primary font-semibold text-primary-foreground shadow-[0_10px_30px_-10px_var(--ring)] transition-[box-shadow,filter] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.98]",
    size === "lg" ? "min-h-12 px-7 text-base" : "min-h-10 px-5 text-sm",
    className,
  );

  const inner = (
    <>
      {children}
      {arrow ? (
        <ArrowRight
          className="size-4 transition-transform duration-300 group-hover:translate-x-1"
          aria-hidden
        />
      ) : null}
    </>
  );

  if (to) {
    return (
      <Link
        ref={ref as React.Ref<HTMLAnchorElement>}
        to={to}
        className={cls}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
      >
        {inner}
      </Link>
    );
  }
  return (
    <button
      ref={ref as React.Ref<HTMLButtonElement>}
      type="button"
      onClick={onClick}
      className={cls}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      {inner}
    </button>
  );
}

// ── GhostCTA ────────────────────────────────────────────────────────────
// The quiet companion: hairline border, no fill. For secondary actions.
export function GhostCTA({
  to,
  children,
  className,
  size = "lg",
}: {
  to: string;
  children: ReactNode;
  className?: string;
  size?: "md" | "lg";
}) {
  return (
    <Link
      to={to}
      className={cn(
        "interactive-press inline-flex items-center justify-center gap-2 rounded-full border border-border bg-white/[0.03] font-semibold text-foreground transition-colors hover:border-amber-400/40 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        size === "lg" ? "min-h-12 px-7 text-base" : "min-h-10 px-5 text-sm",
        className,
      )}
    >
      {children}
    </Link>
  );
}

// ── SignatureBackdrop ───────────────────────────────────────────────────
// Signature motif wrapper: Meskel lattice + film grain + aurora orbs.
// Purely decorative — aria-hidden, pointer-events-none, composited once.
export function SignatureBackdrop({
  variant = "hero",
  className,
}: {
  variant?: "hero" | "section";
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn("pattern-meskel grain pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      {variant === "hero" ? (
        <>
          <div className="aurora-orb aurora-orb-1" />
          <div className="aurora-orb aurora-orb-3" />
          <div className="aurora-orb aurora-orb-4" />
        </>
      ) : (
        <div className="aurora-orb aurora-orb-2" />
      )}
    </div>
  );
}

// ── StatRing ────────────────────────────────────────────────────────────
// A small SVG progress ring — honest numbers only, no fake data.
export function StatRing({
  value,
  size = 64,
  stroke = 6,
  label,
  className,
}: {
  /** 0–100. */
  value: number;
  size?: number;
  stroke?: number;
  label?: string;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className={cn("relative inline-flex items-center justify-center", className)}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          className="stroke-amber-400 transition-[stroke-dashoffset] duration-700"
          strokeDasharray={c}
          strokeDashoffset={c - (clamped / 100) * c}
        />
      </svg>
      <span className="absolute font-mono text-xs font-bold">
        {label ?? `${Math.round(clamped)}%`}
      </span>
    </div>
  );
}
