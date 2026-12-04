// ═══════════════════════════════════════════════════════════════════════
// HeroCards — the five fixture product cards of the cinematic hero.
//
// A library book tile, an AI-tutor chat pair, an exam timer ring, a
// streak/XP chip and a Squad live tile — built from the real DS surface
// (glass-panel/glass-chip primitives + lucide icons). Fixture data uses
// honest copy only: localized i18n labels where they exist
// (libraryTypes.*, home.statStreak, companion.groups.title) and the
// page's existing demo-script text for the tutor bubble — no invented
// marketing stats. The whole composition is decorative: aria-hidden,
// no focus targets, pointer-events pass through the collage container.
// ═══════════════════════════════════════════════════════════════════════

import { BookOpen, Flame, Video } from "lucide-react";
import { cn } from "@/lib/utils";

export const FIXTURE_SUBJECT = "Mathematics";
export const FIXTURE_GRADE = "Grade 12";
export const FIXTURE_STREAK_DAYS = 12;
export const FIXTURE_TIMER = "42:18";

export interface HeroCardLabels {
  book: string;
  tutor: string;
  timer: string;
  streak: string;
  squad: string;
  tutorLines: string[];
}

export function CardShell({
  className,
  children,
  label,
}: {
  className?: string;
  children: React.ReactNode;
  label?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "glass-panel rounded-2xl p-3.5 text-left shadow-[0_18px_50px_-20px_rgb(0_0_0/0.45)]",
        className,
      )}
      data-label={label}
    >
      {children}
    </div>
  );
}

export function BookCard({ label }: { label: string }) {
  return (
    <CardShell label={label} className="w-full">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-amber-400/25 bg-amber-400/10 text-amber-300">
          <BookOpen className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <div className="truncate text-sm font-bold leading-tight">
            {FIXTURE_SUBJECT}
          </div>
          <div className="font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            {FIXTURE_GRADE} · {label}
          </div>
        </div>
      </div>
    </CardShell>
  );
}

export function TutorCard({ lines }: { lines: string[] }) {
  return (
    <CardShell label="tutor" className="w-full">
      <div className="flex flex-col gap-1.5">
        <div className="max-w-[92%] self-end rounded-xl rounded-br-sm bg-primary px-2.5 py-1.5 text-[11px] leading-snug text-primary-foreground">
          {lines[0]}
        </div>
        <div className="max-w-[95%] self-start rounded-xl rounded-bl-sm border border-border/70 bg-white/[0.04] px-2.5 py-1.5 text-[11px] leading-snug text-foreground/85 [display:-webkit-box] [-webkit-line-clamp:3] [-webkit-box-orient:vertical] overflow-hidden">
          {lines[1]}
        </div>
      </div>
    </CardShell>
  );
}

export function TimerCard({ label }: { label: string }) {
  const size = 44;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = 0.62;
  return (
    <CardShell label={label} className="w-full">
      <div className="flex items-center gap-2.5">
        <span className="relative inline-flex size-11 shrink-0 items-center justify-center">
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
              className="stroke-amber-400"
              strokeDasharray={c}
              strokeDashoffset={c - pct * c}
            />
          </svg>
          <span className="absolute font-mono text-[8px] font-bold">
            {FIXTURE_TIMER}
          </span>
        </span>
        <div className="font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          {label}
        </div>
      </div>
    </CardShell>
  );
}

export function StreakCard({ label }: { label: string }) {
  return (
    <CardShell label={label} className="w-full">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-rose-400/25 bg-rose-400/10 text-rose-300">
          <Flame className="size-4" aria-hidden />
        </span>
        <div>
          <div className="text-sm font-bold leading-tight">
            {FIXTURE_STREAK_DAYS} · {label}
          </div>
          <div className="font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            +250 XP
          </div>
        </div>
      </div>
    </CardShell>
  );
}

export function SquadCard({ label }: { label: string }) {
  return (
    <CardShell label={label} className="w-full">
      <div className="flex items-center gap-2.5">
        <span className="relative inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-teal-400/25 bg-teal-400/10 text-teal-300">
          <Video className="size-4" aria-hidden />
          <span className="absolute -right-0.5 -top-0.5 flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-70" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
          </span>
        </span>
        <div className="min-w-0">
          <div className="truncate text-sm font-bold leading-tight">{label}</div>
          <div className="flex gap-1 pt-0.5">
            {["AA", "HJ", "MT"].map((n) => (
              <span
                key={n}
                className="inline-flex size-4 items-center justify-center rounded-full border border-border/60 bg-white/[0.06] font-mono text-[7px] font-bold text-muted-foreground"
              >
                {n}
              </span>
            ))}
          </div>
        </div>
      </div>
    </CardShell>
  );
}
