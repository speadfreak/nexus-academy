// /coverage — public coverage map. No auth required.
//
// REBUILT for MERIDIAN (frontend-rebuild round 2): a Landing-grade
// cinematic page — editorial hero over the Meskel signature backdrop with
// a scroll parallax, honest quick stats, the grade × subject matrix as a
// designed table, marginal totals, and a single clear CTA to /auth.
//
// CONTRACT PRESERVED (extracted verbatim from the previous page):
//   • Backend call: useQuery(api.coverage.getCoverageMatrix) — no args,
//     whole matrix shipped in one round trip, filtered client-side.
//   • HONEST data: every cell shows the real count; 0 stays visible as a
//     dim "gap" cell. No inflating numbers anywhere.
//   • Filters: stream (all/natural/social/common) + content type
//     (all/textbook/past_exam/worksheet/student_guide/teacher_guide).
//   • Marginal totals by grade / content type / stream + grand total.
//
// Design: MERIDIAN design system (docs/DESIGN_SYSTEM.md) — Fraunces
// display lines, token-based glass panels, Reveal scroll reveals,
// transform/opacity-only motion, dual-theme (Highland Paper/Night).

import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";
import { motion, useScroll, useTransform } from "framer-motion";
import {
  BookOpen,
  CheckCircle2,
  Grid3x3,
  Layers,
  Library,
  Lock,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import {
  CONTENT_TYPES,
  CONTENT_TYPE_LABELS,
  STREAM_LABELS,
  type ContentType,
} from "@/convex/constants";
import { cn } from "@/lib/utils";
import {
  Eyebrow,
  GhostCTA,
  Reveal,
  SignatureBackdrop,
  SignatureCTA,
} from "@/components/ds";
import { SiteFooter } from "@/components/MarketingLayout";

// ── i18n helper — every string is a namespaced key with an English
//    defaultValue so the page renders correctly before translations land. ──
function useCoverageT() {
  const { t } = useTranslation(["pages"]);
  // Interpolation values are spread into the options object (i18next
  // resolves {{var}} placeholders from top-level options).
  return (key: string, defaultValue: string, values?: Record<string, unknown>) =>
    t(`pages:coverage.${key}`, { defaultValue, ...values }) as string;
}

// ── Cell tone — token-based so both themes read. Filled cells warm up
//    (heritage gold washes); gap cells stay quiet and visibly dim. ────────
function coverageTone(count: number): {
  cell: string;
  number: string;
  ring: string;
  glow: boolean;
} {
  if (count === 0) {
    return {
      cell: "border-border/50 bg-transparent",
      number: "text-muted-foreground/35",
      ring: "",
      glow: false,
    };
  }
  if (count === 1) {
    return {
      cell: "bg-amber-400/[0.08] border-amber-400/20",
      number: "text-foreground/75",
      ring: "",
      glow: false,
    };
  }
  if (count <= 3) {
    return {
      cell: "bg-amber-400/[0.14] border-amber-400/30",
      number: "text-foreground/90",
      ring: "",
      glow: false,
    };
  }
  if (count <= 8) {
    return {
      cell: "bg-amber-400/[0.22] border-amber-400/45",
      number: "text-foreground",
      ring: "ring-1 ring-amber-400/35",
      glow: true,
    };
  }
  // 9+
  return {
    cell: "bg-amber-400/[0.3] border-amber-400/60",
    number: "text-foreground font-bold",
    ring: "ring-1 ring-amber-400/55",
    glow: true,
  };
}

// ── Page component ─────────────────────────────────────────────────────

export default function Coverage() {
  const tx = useCoverageT();
  // CONTRACT: same public query, unchanged — the whole matrix in one call.
  const matrixQuery = useQuery(api.coverage.getCoverageMatrix);
  const [streamFilter, setStreamFilter] = useState<"all" | "natural" | "social" | "common">("all");
  const [contentTypeFilter, setContentTypeFilter] = useState<"all" | ContentType>(CONTENT_TYPES[0] as ContentType);

  // Guard for harness "empty" state (the shared resolver returns [] for
  // unknown shapes) and for any partial payload — a matrix without totals
  // is treated as not-yet-loaded, never rendered.
  const matrix = matrixQuery && typeof matrixQuery === "object" && "totals" in matrixQuery ? matrixQuery : undefined;

  const grandTotal = matrix?.totals.grandTotal ?? 0;
  const hasCoverage = grandTotal > 0;

  // Hero parallax — backdrop drifts on scroll (transform/opacity only).
  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const latticeY = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  const latticeOpacity = useTransform(scrollYProgress, [0, 0.8], [1, 0.3]);

  return (
    <div className="relative min-h-screen">
      {/* ── Ambient field (page-wide, painted once) ── */}
      <div aria-hidden className="pattern-meskel grain pointer-events-none fixed inset-0 overflow-hidden">
        <div className="aurora-orb aurora-orb-4" />
      </div>

      {/* ── Compact top bar ── */}
      <header className="relative z-20 mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 pt-6 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-2.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          <img src="/logo.svg" alt="" className="size-8 rounded-lg" />
          <span className="font-display text-lg font-semibold tracking-tight">Learnyx</span>
          <span className="hidden rounded-full border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-widest text-amber-300 sm:inline">
            ET 🇪🇹
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to="/pricing"
            className="hidden rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground md:inline-flex"
          >
            Pricing
          </Link>
          <SignatureCTA to="/auth?returnTo=%2Fdashboard" size="md">
            {tx("nav.startFree", "Start free")}
          </SignatureCTA>
        </div>
      </header>

      {/* ── Editorial hero — the signature scroll moment ── */}
      <section ref={heroRef} className="relative overflow-hidden">
        <motion.div aria-hidden style={{ y: latticeY, opacity: latticeOpacity }} className="absolute inset-0">
          <SignatureBackdrop variant="hero" />
        </motion.div>

        <div className="relative mx-auto max-w-7xl px-4 pb-10 pt-16 sm:px-6 sm:pt-24">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-3xl"
          >
            <Eyebrow icon={Sparkles}>{tx("eyebrow", "Honest coverage · no inflation")}</Eyebrow>
            <h1 className="hero-display mt-6 text-4xl leading-[1.06] sm:text-6xl">
              <span className="block">{tx("title1", "See")}</span>
              <span className="brush-underline text-gradient block">{tx("title2", "exactly")}</span>
              <span className="block">{tx("title3", "what's inside")}</span>
            </h1>
            <p className="mt-5 max-w-2xl text-balance text-base leading-relaxed text-muted-foreground sm:text-lg">
              {tx(
                "lede",
                "Every subject. Every grade. Every content type. This is the real state of our library — filled cells mean we have it, dimmed cells are gaps we're working to fill. No inflating numbers, no hidden counts.",
              )}
            </p>
          </motion.div>

          {/* Quick stats — real numbers only, from the matrix itself */}
          {matrix && (
            <Reveal className="mt-8" delay={120}>
              <div className="flex flex-wrap gap-3">
                <QuickStat
                  icon={<Library className="size-4" aria-hidden />}
                  value={grandTotal}
                  label={tx("stats.total", "total resources")}
                />
                <QuickStat
                  icon={<BookOpen className="size-4" aria-hidden />}
                  value={matrix.subjects.length}
                  label={tx("stats.subjects", "subjects")}
                />
                <QuickStat
                  icon={<Layers className="size-4" aria-hidden />}
                  value={matrix.grades.length * matrix.contentTypes.length * matrix.subjects.length}
                  label={tx("stats.cells", "cells")}
                />
                <QuickStat
                  icon={<CheckCircle2 className="size-4" aria-hidden />}
                  value={matrix.cells.filter((c) => c.count > 0).length}
                  label={tx("stats.filled", "filled")}
                  tone="emerald"
                />
              </div>
            </Reveal>
          )}
        </div>
      </section>

      {/* ── Filters + matrix ── */}
      <div className="relative mx-auto max-w-7xl px-4 pb-8 sm:px-6">
        <Reveal delay={60}>
          <div className="glass-panel flex flex-wrap items-center gap-3 rounded-2xl p-3 sm:p-4">
            <div className="flex items-center gap-2">
              <Grid3x3 className="size-4 text-muted-foreground" aria-hidden />
              <span className="type-caption font-bold uppercase tracking-[0.18em] text-muted-foreground">
                {tx("filters.label", "Filters")}
              </span>
            </div>

            {/* Stream filter */}
            <div className="flex flex-wrap gap-1.5">
              {(["all", "natural", "social", "common"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setStreamFilter(s)}
                  className={cn(
                    "interactive-press cursor-pointer rounded-lg px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider transition-colors",
                    streamFilter === s
                      ? "bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30"
                      : "bg-transparent text-muted-foreground hover:bg-white/[0.05] hover:text-foreground",
                  )}
                >
                  {s === "all" ? tx("filters.allStreams", "All streams") : STREAM_LABELS[s]}
                </button>
              ))}
            </div>

            <div className="hidden h-6 w-px bg-border sm:block" aria-hidden />

            {/* Content type filter */}
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setContentTypeFilter("all")}
                className={cn(
                  "interactive-press cursor-pointer rounded-lg px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider transition-colors",
                  contentTypeFilter === "all"
                    ? "bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30"
                    : "bg-transparent text-muted-foreground hover:bg-white/[0.05] hover:text-foreground",
                )}
              >
                {tx("filters.allTypes", "All types")}
              </button>
              {CONTENT_TYPES.map((ct) => (
                <button
                  key={ct}
                  onClick={() => setContentTypeFilter(ct as ContentType)}
                  className={cn(
                    "interactive-press cursor-pointer rounded-lg px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider transition-colors",
                    contentTypeFilter === ct
                      ? "bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30"
                      : "bg-transparent text-muted-foreground hover:bg-white/[0.05] hover:text-foreground",
                  )}
                >
                  {CONTENT_TYPE_LABELS[ct as ContentType]}
                </button>
              ))}
            </div>
          </div>
        </Reveal>

        {/* Matrix / skeleton / honest empty state */}
        <div className="mt-6">
          {matrix === undefined ? (
            <CoverageSkeleton />
          ) : !hasCoverage ? (
            <EmptyCoverage tx={tx} />
          ) : (
            <CoverageMatrixView
              matrix={matrix}
              streamFilter={streamFilter}
              contentTypeFilter={contentTypeFilter}
              tx={tx}
            />
          )}
        </div>

        {/* ── Marginal totals ── */}
        {matrix && hasCoverage && (
          <Reveal className="mt-6 grid gap-4 sm:grid-cols-3" delay={80}>
            <TotalsCard
              title={tx("totals.byGrade", "By grade")}
              icon={<TrendingUp className="size-4" aria-hidden />}
              rows={matrix.grades.map((g) => ({
                label: `Grade ${g}`,
                value: matrix.totals.byGrade[g] ?? 0,
              }))}
            />
            <TotalsCard
              title={tx("totals.byContentType", "By content type")}
              icon={<Layers className="size-4" aria-hidden />}
              rows={CONTENT_TYPES.map((ct) => ({
                label: CONTENT_TYPE_LABELS[ct as ContentType],
                value: matrix.totals.byContentType[ct as ContentType] ?? 0,
              }))}
            />
            <TotalsCard
              title={tx("totals.byStream", "By stream")}
              icon={<BookOpen className="size-4" aria-hidden />}
              rows={(["natural", "social", "common"] as const).map((s) => ({
                label: STREAM_LABELS[s],
                value: matrix.subjects
                  .filter((sub) => sub.stream === s)
                  .reduce((sum, sub) => sum + (matrix.totals.bySubject[sub._id] ?? 0), 0),
              }))}
            />
          </Reveal>
        )}

        {/* ── Premium note → single CTA to /auth ── */}
        <Reveal className="mt-8" delay={60}>
          <div className="glass-panel flex flex-col items-start justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:items-center sm:p-7">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/10 text-amber-300">
                <Lock className="size-5" aria-hidden />
              </div>
              <div className="min-w-0">
                <p className="text-base font-semibold text-foreground">
                  {tx("premium.title", "Some resources are premium")}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {tx(
                    "premium.body",
                    "Free trial gives you 14 active days to explore everything — keep your account, cancel anytime.",
                  )}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <SignatureCTA to="/auth?returnTo=%2Fdashboard">
                {tx("premium.cta", "Start free trial")}
              </SignatureCTA>
              <GhostCTA to="/library" size="md">
                {tx("premium.secondary", "Open the library")}
              </GhostCTA>
            </div>
          </div>
        </Reveal>
      </div>

      <SiteFooter />
    </div>
  );
}

// ── CoverageMatrixView — extracted so TypeScript can prove matrix is
//    defined inside the .map() callbacks. Data logic (grouping, cell
//    lookup, per-filter counting) is preserved verbatim. ────────────────

type CoverageMatrixData = NonNullable<
  ReturnType<typeof useQuery<typeof api.coverage.getCoverageMatrix>>
>;

type Tx = (key: string, defaultValue: string, values?: Record<string, unknown>) => string;

function CoverageMatrixView({
  matrix,
  streamFilter,
  contentTypeFilter,
  tx,
}: {
  matrix: CoverageMatrixData;
  streamFilter: "all" | "natural" | "social" | "common";
  contentTypeFilter: "all" | ContentType;
  tx: Tx;
}) {
  // Group subjects by stream (respecting the filter).
  const subjectsByStream = useMemo(() => {
    const map = new Map<string, typeof matrix.subjects>();
    for (const subject of matrix.subjects) {
      if (streamFilter !== "all" && subject.stream !== streamFilter) continue;
      if (!map.has(subject.stream)) map.set(subject.stream, []);
      map.get(subject.stream)!.push(subject);
    }
    return map;
  }, [matrix, streamFilter]);

  // Cell lookup: `${subjectId}:${grade}:${contentType}` -> count.
  const cellMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const cell of matrix.cells) {
      m.set(`${cell.subjectId}:${cell.grade}:${cell.contentType}`, cell.count);
    }
    return m;
  }, [matrix]);

  const getCount = (subjectId: string, grade: number): number => {
    if (contentTypeFilter === "all") {
      let total = 0;
      for (const ct of CONTENT_TYPES) {
        total += cellMap.get(`${subjectId}:${grade}:${ct}`) ?? 0;
      }
      return total;
    }
    return cellMap.get(`${subjectId}:${grade}:${contentTypeFilter}`) ?? 0;
  };

  return (
    <div className="flex flex-col gap-6">
      {[...subjectsByStream.entries()].map(([stream, subjects], streamIdx) => {
        const streamTotal = subjects.reduce(
          (sum, s) => sum + (matrix.totals.bySubject[s._id] ?? 0),
          0,
        );
        return (
          <Reveal key={stream} delay={streamIdx * 80}>
            <div className="glass-panel rounded-3xl p-5 sm:p-6">
              {/* Stream header */}
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-8 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300">
                    <BookOpen className="size-4" aria-hidden />
                  </div>
                  <div>
                    <p className="type-caption font-bold uppercase tracking-[0.18em] text-foreground">
                      {STREAM_LABELS[stream as keyof typeof STREAM_LABELS] ?? stream}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {tx("streamMeta", "{{subjects}} subjects · {{resources}} resources", {
                        subjects: subjects.length,
                        resources: streamTotal,
                      })}
                    </p>
                  </div>
                </div>
              </div>

              {/* Matrix grid — grades as columns, subjects as rows */}
              <div className="overflow-x-auto pb-1">
                <table className="w-full border-collapse">
                  <thead>
                    <tr>
                      <th className="sticky left-0 z-10 bg-background/85 p-2 text-left font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground backdrop-blur-sm">
                        {tx("table.subject", "Subject")}
                      </th>
                      {matrix.grades.map((grade) => (
                        <th
                          key={grade}
                          className="p-2 text-center font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
                        >
                          G{grade}
                        </th>
                      ))}
                      <th className="p-2 text-right font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        {tx("table.total", "Total")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjects.map((subject) => {
                      const rowTotal = matrix.totals.bySubject[subject._id] ?? 0;
                      return (
                        <tr key={subject._id}>
                          <td className="sticky left-0 z-10 bg-background/85 p-2 backdrop-blur-sm">
                            <div className="flex items-center gap-2">
                              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/10 font-mono text-[11px] font-bold text-amber-300">
                                {subject.name[0]?.toUpperCase() ?? "?"}
                              </div>
                              <span className="truncate text-sm font-semibold text-foreground">
                                {subject.name}
                              </span>
                            </div>
                          </td>
                          {matrix.grades.map((grade) => {
                            const count = getCount(subject._id, grade);
                            const tone = coverageTone(count);
                            return (
                              <td key={grade} className="p-1.5">
                                <div
                                  // transform/opacity-only hover — no layout animation
                                  className={cn(
                                    "relative flex size-12 cursor-default items-center justify-center rounded-xl border font-mono text-sm tabular-nums transition-[transform,box-shadow] duration-200 hover:z-10 hover:scale-110 sm:size-14",
                                    tone.cell,
                                    tone.number,
                                    tone.ring,
                                    tone.glow && "shadow-[0_0_16px_-4px_rgb(251_191_36/0.4)]",
                                  )}
                                  title={
                                    count === 0
                                      ? `${subject.name} · Grade ${grade} · ${contentTypeFilter === "all" ? tx("tooltip.allTypes", "all types") : CONTENT_TYPE_LABELS[contentTypeFilter]} — ${tx("tooltip.gap", "gap (nothing here yet)")}`
                                      : `${subject.name} · Grade ${grade} · ${count} ${contentTypeFilter === "all" ? tx("tooltip.resource", "resource", { count }) : CONTENT_TYPE_LABELS[contentTypeFilter]}`
                                  }
                                >
                                  {count === 0 ? (
                                    <span className="text-xs">—</span>
                                  ) : (
                                    count
                                  )}
                                </div>
                              </td>
                            );
                          })}
                          <td className="p-2 text-right">
                            <span className="font-mono text-sm font-bold tabular-nums text-foreground">
                              {rowTotal}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </Reveal>
        );
      })}
    </div>
  );
}

// ── Small helpers ─────────────────────────────────────────────────────

function QuickStat({
  icon,
  value,
  label,
  tone = "default",
}: {
  icon: React.ReactNode;
  value: number;
  label: string;
  tone?: "default" | "emerald";
}) {
  return (
    <div
      className={cn(
        "glass-chip flex items-center gap-2.5 rounded-xl px-3.5 py-2.5",
        tone === "emerald" && "border-emerald-400/20 bg-emerald-400/[0.07]",
      )}
    >
      <span className={cn(tone === "emerald" ? "text-emerald-300" : "text-amber-300")}>
        {icon}
      </span>
      <div>
        <p
          className={cn(
            "font-mono text-lg font-bold tabular-nums",
            tone === "emerald" ? "text-emerald-300" : "text-foreground",
          )}
        >
          {value}
        </p>
        <p className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground/70">
          {label}
        </p>
      </div>
    </div>
  );
}

function TotalsCard({
  title,
  icon,
  rows,
}: {
  title: string;
  icon: React.ReactNode;
  rows: Array<{ label: string; value: number }>;
}) {
  return (
    <div className="glass-panel rounded-2xl p-4">
      <div className="flex items-center gap-2">
        <div className="flex size-7 items-center justify-center rounded-lg bg-amber-400/10 text-amber-300">
          {icon}
        </div>
        <p className="type-caption font-bold uppercase tracking-[0.18em] text-muted-foreground">
          {title}
        </p>
      </div>
      <div className="mt-3 flex flex-col gap-1.5">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-2 rounded-lg bg-transparent px-3 py-1.5"
          >
            <span className="truncate text-xs font-medium text-muted-foreground">
              {row.label}
            </span>
            <span className="font-mono text-sm font-bold tabular-nums text-foreground">
              {row.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CoverageSkeleton() {
  return (
    <div className="glass-panel animate-pulse rounded-3xl p-5 sm:p-6" aria-hidden>
      <div className="mb-4 h-8 w-40 rounded-xl bg-muted" />
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex gap-2">
            <div className="h-12 w-32 rounded-xl bg-muted sm:w-40" />
            {[0, 1, 2, 3].map((j) => (
              <div
                key={j}
                className="h-12 w-12 rounded-xl bg-muted sm:w-14"
                style={{ animationDelay: `${(i * 4 + j) * 30}ms` }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyCoverage({ tx }: { tx: Tx }) {
  return (
    <div className="glass-soft flex flex-col items-center rounded-3xl px-6 py-16 text-center">
      <div className="relative">
        <div className="flex size-16 items-center justify-center rounded-2xl bg-amber-400/[0.08] text-amber-300 shadow-[0_0_40px_-12px_rgb(251_191_36/0.6)]">
          <Library className="size-7" aria-hidden />
        </div>
        <div className="absolute -right-1 -top-1 flex size-6 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
          <Sparkles className="size-3" aria-hidden />
        </div>
      </div>
      <h3 className="hero-display mt-6 text-2xl">{tx("empty.title", "Library is being curated")}</h3>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {tx(
          "empty.body",
          "We're still uploading our first batch of textbooks, past exams, and worksheets. Check back soon — new resources land every week.",
        )}
      </p>
      <GhostCTA to="/" className="mt-6">
        {tx("empty.cta", "Back to home")}
      </GhostCTA>
    </div>
  );
}
