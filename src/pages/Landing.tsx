// ═══════════════════════════════════════════════════════════════════════
// Landing — MERIDIAN cinematic homepage (frontend-rebuild)
//
// A long scroll story: editorial hero with the Meskel-lattice signature
// parallax moment → the problem/solution narrative → streams → library →
// the 13-tool companion grid → scripted AI-tutor demo (static, no live
// API calls from the public page) → mock engine → honest gamification →
// Squads → pricing teaser (real configKeys prices) → REAL testimonials
// only (empty state when none) → founder quote → schools (feature-gated)
// → final CTA → footer.
//
// PRESERVED from the previous page: auth-aware CTAs, affiliate welcome
// strip, announcements, school feature gating, founder credit (JJ),
// theme toggle, language switcher in the footer, all landing.* i18n keys.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";
import {
  Atom,
  AudioLines,
  Award,
  BookOpen,
  Brain,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Dna,
  FlaskConical,
  GraduationCap,
  Landmark,
  Languages,
  ChevronRight,
  Compass,
  Layers,
  Map,
  MessageSquareText,
  Moon,
  NotebookPen,
  Presentation,
  Sigma,
  Sparkles,
  Star,
  Sun,
  Timer,
  TrendingUp,
  Trophy,
  Users,
  Wand2,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { AnimatePresence, motion, useScroll, useTransform, type MotionStyle } from "framer-motion";
import { cn } from "@/lib/utils";
import { CinematicNav, type CinematicNavLink } from "@/components/marketing/CinematicNav";
import { initHeroSmoothScroll } from "@/lib/hero-scroll";
import {
  BookCard,
  StreakCard,
  TimerCard,
  TutorCard,
  type HeroCardLabels,
} from "@/components/marketing/HeroCards";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/hooks/use-auth";
import { useSchoolFeatureEnabled } from "@/hooks/useSchoolFeature";
import AffiliateWelcomeStrip from "@/components/affiliate/AffiliateWelcomeStrip";
import { useTheme } from "@/components/theme-provider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { SiteFooter } from "@/components/MarketingLayout";
import {
  Eyebrow,
  GhostCTA,
  Reveal,
  SectionHeading,
  SignatureCTA,
  SignatureBackdrop,
} from "@/components/ds";
import logo from "@/assets/learnyx-logo.svg";

type StreamSubject = { name: string; slug: string; icon: typeof Languages; shared?: boolean };

// English, Mathematics and the SAT are sat by EVERY candidate — they're part
// of both tracks, so each stream card lists them with the "both streams" tag.
const SHARED_SUBJECTS: StreamSubject[] = [
  { name: "English", slug: "english", icon: Languages, shared: true },
  { name: "Mathematics", slug: "mathematics", icon: Sigma, shared: true },
  { name: "Scholastic Aptitude Test", slug: "scholastic-aptitude-test", icon: Brain, shared: true },
];

const STREAMS: {
  name: string;
  stream: string;
  slug: string;
  description: string;
  subjects: StreamSubject[];
}[] = [
  {
    name: "Natural Science",
    stream: "natural",
    slug: "stream/natural",
    description:
      "The science track for STEM-bound students — physics, chemistry and biology, exam-ready.",
    subjects: [
      { name: "Physics", slug: "physics", icon: Atom },
      { name: "Chemistry", slug: "chemistry", icon: FlaskConical },
      { name: "Biology", slug: "biology", icon: Dna },
      ...SHARED_SUBJECTS,
    ],
  },
  {
    name: "Social Science",
    stream: "social",
    slug: "stream/social",
    description:
      "The humanities track — history, geography and economics, aligned to the national syllabus.",
    subjects: [
      { name: "History", slug: "history", icon: Landmark },
      { name: "Geography", slug: "geography", icon: Map },
      { name: "Economics", slug: "economics", icon: TrendingUp },
      ...SHARED_SUBJECTS,
    ],
  },
];

const CONTENT_TYPES = [
  {
    name: "Textbooks",
    type: "textbook",
    icon: BookOpen,
    description:
      "Full grade-level textbooks, chapter by chapter, ready for offline study.",
  },
  {
    name: "Past Exams",
    type: "past_exam",
    icon: CalendarDays,
    description:
      "Authentic national examination papers from recent years, with answer-ready formats.",
  },
  {
    name: "Worksheets",
    type: "worksheet",
    icon: ClipboardList,
    description:
      "Topic-focused practice sets that drill the concepts exams actually test.",
  },
  {
    name: "Student Guides",
    type: "student_guide",
    icon: GraduationCap,
    description:
      "Walkthroughs, summaries and revision roadmaps built for exam season.",
  },
  {
    name: "Teacher Guides",
    type: "teacher_guide",
    icon: Presentation,
    description:
      "Curriculum-aligned teaching notes and marking guidance for educators.",
  },
];

const STATS = [
  { value: "09", label: "Core subjects" },
  { value: "4", label: "Grades covered" },
  { value: "05", label: "Resource types" },
  { value: "14", label: "Active trial days" },
];

const COMPANION_ICONS: LucideIcon[] = [
  Brain, Wand2, MessageSquareText, Map, Timer, NotebookPen, AudioLines, GraduationCap, Users,
  Trophy, Layers, TrendingUp, CalendarDays,
];

const COMPANION_TAGS = [
  "tutor", "digital-exams", "quizzes", "plans", "focus", "notes", "vibe", "mock-exam", "groups",
  "achievements", "flashcards", "journey", "calendar",
];

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

// ── Reduced motion — respects BOTH the OS preference and the app's own
// html.reduce-motion accessibility setting (Settings → Accessibility). ───
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== "undefined" &&
      (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        document.documentElement.classList.contains("reduce-motion")),
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () =>
      setReduced(
        mq.matches || document.documentElement.classList.contains("reduce-motion"),
      );
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);
  return reduced;
}

// ── Boot gate — the MERIDIAN Ignition preloader (index.html) lifts its
// curtain when React commits, signaled via `lx:app-ready`. The hero
// entrance starts with that curtain lift so the two choreograph into one
// shot. Hard fallback: never wait longer than 2.2s. ──────────────────────
function useBootGate(): boolean {
  const [booted, setBooted] = useState(
    () =>
      typeof window !== "undefined" &&
      (document.documentElement.classList.contains("lx-skip-boot") ||
        Boolean((window as unknown as Record<string, boolean>).__LX_APP_READY)),
  );
  useEffect(() => {
    if (booted) return;
    const onReady = () => setBooted(true);
    window.addEventListener("lx:app-ready", onReady, { once: true });
    const fallback = window.setTimeout(() => setBooted(true), 2200);
    return () => {
      window.removeEventListener("lx:app-ready", onReady);
      window.clearTimeout(fallback);
    };
  }, [booted]);
  return booted;
}

// ── Rotating headline — masked word-by-word reveal ──────────────────────
// Each line of the sequence gets a clean ENTER (words rise out of their
// own overflow masks), HOLD, and EXIT (masked, staggered back up) — no
// cross-fades, no ghosting, no clipped leftovers. The key phrase (last
// line) carries the gold gradient + halo. Under reduced motion (OS or the
// app's reduce-motion setting) the headline renders as a clean static
// stack of all three lines with zero animation. The <h1> always carries
// the full text via aria-label so screen readers read the whole phrase.
function RotatingHeadline({
  lines,
  reduced,
  booted,
}: {
  lines: string[];
  reduced: boolean;
  booted: boolean;
}) {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    // Rotation only starts once the MERIDIAN Ignition curtain has lifted
    // (or been skipped) — but the FIRST line's entrance plays on mount so
    // the LCP paint is never delayed behind the preloader (see Hero).
    if (reduced || !booted || lines.length <= 1) return;
    const id = window.setInterval(
      () => setIdx((i) => (i + 1) % lines.length),
      3300,
    );
    return () => window.clearInterval(id);
  }, [reduced, booted, lines.length]);

  // Static final state — reduced motion: all three lines, no animation.
  if (reduced) {
    return (
      <h1 className="hero-display mt-6 text-[2.5rem] leading-[1.08] sm:mt-7 sm:text-6xl md:text-7xl">
        {lines.map((line, i) => (
          <span key={i} className="block">
            {i === lines.length - 1 ? (
              <span className="brush-underline text-gradient">{line}</span>
            ) : (
              line
            )}
          </span>
        ))}
      </h1>
    );
  }

  const isKey = idx === lines.length - 1;
  const words = lines[idx]?.split(" ") ?? [];

  return (
    <h1
      aria-label={lines.join(" ")}
      className="hero-display mt-6 grid text-[2.5rem] leading-[1.08] sm:mt-7 sm:text-6xl md:text-7xl"
    >
      {/* Reserve room for a wrapped line so rotation never shifts layout
          (mobile lines can wrap to 2 rows; desktop lines never do). */}
      <span aria-hidden="true" className="block min-h-[2.28em] sm:min-h-[1.12em]">
        <AnimatePresence mode="wait">
          <motion.span
            key={`line-${idx}`}
            className="block text-balance"
            variants={{
              hold: { transition: { staggerChildren: 0.055, delayChildren: 0.05 } },
              exit: {
                transition: { staggerChildren: 0.028, staggerDirection: -1 },
              },
            }}
            initial="masked"
            animate="hold"
            exit="exit"
          >
            {words.map((w, wi) => (
              <span key={wi}>
                <span
                  className="inline-block overflow-hidden pb-[0.16em] -mb-[0.16em] align-bottom"
                >
                  <motion.span
                    className={cn(
                      "inline-block will-change-transform",
                      isKey && booted && "brush-underline text-gradient hero-key-halo",
                    )}
                    variants={{
                      masked: { y: "115%", opacity: 0 },
                      hold: {
                        y: "0%",
                        opacity: 1,
                        transition: { duration: 0.62, ease: EASE },
                      },
                      exit: {
                        y: "-115%",
                        opacity: 0,
                        transition: { duration: 0.38, ease: [0.5, 0, 0.75, 0.4] },
                      },
                    }}
                  >
                    {w}
                  </motion.span>
                </span>
                {/* Inter-word space sits OUTSIDE the overflow mask — a
                    trailing space inside an inline-block gets collapsed. */}
                {wi < words.length - 1 ? " " : null}
              </span>
            ))}
          </motion.span>
        </AnimatePresence>
      </span>
    </h1>
  );
}

// ── Hero product cards + desktop collage ─────────────────────────────
// The five fixture cards (book tile, AI-tutor chat pair, exam timer ring,
// streak/XP chip, Squad tile) live in marketing/HeroCards.tsx — shared by
// the mobile grid and the desktop collage. The collage itself (drift +
// tilt + spotlight + scroll convergence) is a separate LAZY chunk: it is
// desktop-only, so mobile never downloads it (see useMedia gate below).

const LazyHeroCollage = lazy(() => import("@/components/marketing/HeroCollage"));

let collagePrefetched = false;
function prefetchHeroCollage() {
  if (collagePrefetched) return;
  collagePrefetched = true;
  void import("@/components/marketing/HeroCollage").catch(() => undefined);
}

// ── Media-query hook — render-side gating (not just CSS hiding) so each
// device class mounts ONLY its own hero composition: the desktop collage
// and its ~20 scroll-motion values never exist on mobile, and the mobile
// card grid never exists on desktop. Keeps the mobile LCP path lean. ────
function useMedia(query: string): boolean {
  const [match, setMatch] = useState(
    () =>
      typeof window !== "undefined" && window.matchMedia(query).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, [query]);
  return match;
}

// ── Hero — the opening shot ──────────────────────────────────────────────
// Scroll-pinned cinematic scene: layered depth (Meskel lattice, aurora
// orbs at three parallax speeds, grain), a pointer-follow spotlight, the
// rotating masked headline, the floating product-card collage, and the
// gold signature CTA. As the user scrolls, the headline compresses and
// the cards converge into the next section. Reduced motion: a calm static
// composition with simple fades — no parallax, no pointer effects.
function Hero({ authed }: { authed: boolean }) {
  const { t } = useTranslation(["landing", "common", "dashboard"]);
  const ref = useRef<HTMLElement | null>(null);
  const reduced = useReducedMotion();
  const booted = useBootGate();
  const isDesktop = useMedia("(min-width: 1024px)");
  // Desktop-only chunk — prefetch as soon as we know we're desktop so the
  // collage floats in with the rest of the entrance, never after.
  useEffect(() => {
    if (isDesktop) prefetchHeroCollage();
  }, [isDesktop]);

  // Lenis — scoped to this section: desktop, fine pointer, motion allowed,
  // and only while the hero intersects the viewport (see lib/hero-scroll).
  useEffect(() => {
    if (!ref.current) return;
    return initHeroSmoothScroll(ref.current);
  }, []);

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });

  // Backdrop layers — three different parallax speeds.
  const latticeY = useTransform(scrollYProgress, [0, 1], ["0%", "24%"]);
  const latticeOpacity = useTransform(scrollYProgress, [0, 0.85], [1, 0.12]);
  const orbsSlowY = useTransform(scrollYProgress, [0, 1], ["0%", "-14%"]);
  const orbsFastY = useTransform(scrollYProgress, [0, 1], ["0%", "-30%"]);

  // Content compression — the headline compresses as the scene scrolls.
  const contentY = useTransform(scrollYProgress, [0, 1], [0, -64]);
  const contentScale = useTransform(scrollYProgress, [0, 1], [1, 0.9]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.78], [1, 0]);
  const cueOpacity = useTransform(scrollYProgress, [0, 0.1], [1, 0]);

  const lines = useMemo(
    () => [
      t("landing:hero.title1"),
      t("landing:hero.title2"),
      t("landing:hero.title3"),
    ],
    [t],
  );

  const collageLabels: HeroCardLabels = {
    book: t("landing:libraryTypes.textbook"),
    tutor: t("landing:companion.aiTutor.title"),
    timer: t("landing:libraryTypes.pastExam"),
    streak: t("dashboard:home.statStreak"),
    squad: t("landing:companion.groups.title"),
    tutorLines: [DEMO_SCRIPT[0].text, DEMO_SCRIPT[1].text],
  };

  // Neutral scroll styles under reduced motion — static composition.
  const layer = (node: React.ReactNode, mvStyle: MotionStyle) => (
    <motion.div
      aria-hidden
      className="absolute inset-0"
      style={reduced ? undefined : mvStyle}
    >
      {node}
    </motion.div>
  );

  return (
    <section
      ref={ref}
      id="top"
      className={cn(
        "relative",
        reduced ? "min-h-[100svh]" : "h-[190svh] md:h-[235svh]",
      )}
    >
      <div
        className={cn(
          "flex flex-col overflow-hidden",
          reduced
            ? "min-h-[100svh]"
            : "sticky top-0 h-[100svh]",
        )}
      >
        {/* Layer 1 — deepest: Meskel lattice (slowest parallax) */}
        {layer(<div className="pattern-meskel absolute inset-0" />, { y: latticeY, opacity: latticeOpacity })}
        {/* Layer 2 — slow aurora field */}
        {layer(
          <>
            <div className="aurora-orb aurora-orb-1" />
            <div className="aurora-orb aurora-orb-3" />
          </>,
          { y: orbsSlowY },
        )}
        {/* Layer 3 — fast orbs (opposite drift → depth separation) */}
        {layer(
          <>
            <div className="aurora-orb aurora-orb-4" />
            <div className="aurora-orb aurora-orb-2" />
          </>,
          { y: orbsFastY },
        )}
        {/* Layer 4 — film grain (static, masked by the layers above) */}
        <div aria-hidden className="grain pointer-events-none absolute inset-0" />

        {/* Desktop floating product-card collage (behind the copy) —
            rendered only on desktop viewports so mobile never pays for it */}
        {isDesktop ? (
          <Suspense fallback={null}>
            <LazyHeroCollage
              reduced={reduced}
              progress={scrollYProgress}
              labels={collageLabels}
            />
          </Suspense>
        ) : null}

        {/* Content column */}
        <motion.div
          style={
            reduced
              ? undefined
              : { y: contentY, scale: contentScale, opacity: contentOpacity }
          }
          className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 pb-10 pt-24 text-center sm:px-6 sm:pt-28 md:pb-16 md:pt-32"
        >
          <motion.div
            initial={!reduced ? { opacity: 0, y: 14 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE }}
          >
            <Eyebrow icon={Sparkles}>{t("landing:hero.eyebrow")}</Eyebrow>
          </motion.div>

          <RotatingHeadline lines={lines} reduced={reduced} booted={booted} />

          <motion.p
            initial={!reduced ? { opacity: 0, y: 16 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45, duration: 0.6, ease: EASE }}
            className="mt-5 max-w-2xl text-balance text-sm leading-relaxed text-muted-foreground sm:mt-6 sm:text-lg"
          >
            {t("landing:hero.subtitle")}
          </motion.p>

          <motion.div
            initial={!reduced ? { opacity: 0, y: 16 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6, duration: 0.6, ease: EASE }}
            className="mt-7 flex w-full flex-wrap items-center justify-center gap-3 sm:mt-9 sm:w-auto"
          >
            <SignatureCTA
              to={authed ? "/dashboard" : "/auth"}
              size="lg"
              className="cta-glow active:scale-95"
            >
              {authed ? t("landing:nav.openApp") : t("landing:hero.cta")}
            </SignatureCTA>
            <GhostCTA to="/coverage" size="lg" className="active:scale-95">
              {t("landing:hero.coverageCta")} {t("landing:hero.coverageCta2")}{" "}
              {t("landing:hero.coverageCta3")}
            </GhostCTA>
          </motion.div>

          {/* Trust line — three quiet facts, no invented numbers */}
          <motion.div
            initial={!reduced ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.85, duration: 0.7 }}
            className="mt-8 hidden flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground sm:mt-10 sm:flex"
          >
            {[t("landing:hero.trustLine1"), t("landing:hero.trustLine2"), t("landing:hero.trustLine3")].map((line) => (
              <span key={line} className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-emerald-400" aria-hidden /> {line}
              </span>
            ))}
          </motion.div>

          {/* Mobile product-card grid — the composition stacks neatly;
              rendered only below lg so desktop never pays for it */}
          {!isDesktop ? (
            <motion.div
              initial={!reduced ? { opacity: 0, y: 18 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.75, duration: 0.55, ease: EASE }}
              className="mt-8 grid w-full max-w-md grid-cols-2 gap-2.5"
            >
              <BookCard label={collageLabels.book} />
              <TutorCard lines={collageLabels.tutorLines} />
              <TimerCard label={collageLabels.timer} />
              <StreakCard label={collageLabels.streak} />
            </motion.div>
          ) : null}
        </motion.div>

        {/* Scroll cue — subtle animated line inside a mouse outline */}
        <motion.div
          style={reduced ? undefined : { opacity: cueOpacity }}
          className="relative z-10 mb-4 flex justify-center md:mb-6"
          aria-hidden
        >
          <span className="flex h-9 w-5 items-start justify-center rounded-full border border-border/80 pt-1.5">
            <span className="scroll-cue-line block h-2 w-[2px] rounded-full bg-amber-300/90" />
          </span>
        </motion.div>
      </div>
    </section>
  );
}

// ── Scripted tutor demo — static, zero live API calls ───────────────────
const DEMO_SCRIPT = [
  { role: "user", text: "Why does ice float on water?" },
  { role: "ai", text: "Water is one of the few substances that expands when it freezes. The hexagonal lattice locks molecules into an open structure, so frozen water is less dense than liquid water — that's why ice floats." },
  { role: "user", text: "Can you turn that into flashcards?" },
  { role: "ai", text: "Done — 3 cards added to your deck, scheduled for review before your next mock exam. Want me to quiz you on them now?" },
] as const;

function TutorDemo() {
  const [step, setStep] = useState(0);
  const reduceMotion = useRef(false);

  useEffect(() => {
    reduceMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion.current) {
      setStep(DEMO_SCRIPT.length);
      return;
    }
    const id = window.setInterval(() => {
      setStep((s) => (s >= DEMO_SCRIPT.length ? 0 : s + 1));
    }, 2600);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="glass-panel w-full max-w-xl rounded-3xl p-4 sm:p-6" aria-label="AI tutor conversation demo">
      <div className="mb-4 flex items-center gap-2 border-b border-border/70 pb-3">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
        </span>
        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
          AI Tutor · live demo
        </span>
      </div>
      <div className="flex min-h-56 flex-col gap-3">
        {DEMO_SCRIPT.slice(0, step).map((m, i) => (
          <motion.div
            key={i}
            initial={reduceMotion.current ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
              m.role === "user"
                ? "self-end rounded-br-md bg-primary text-primary-foreground"
                : "self-start rounded-bl-md border border-border/70 bg-white/[0.04]",
            )}
          >
            {m.text}
          </motion.div>
        ))}
        {step < DEMO_SCRIPT.length ? (
          <div className="flex w-16 items-center gap-1 self-start rounded-2xl border border-border/70 bg-white/[0.04] px-4 py-3" aria-hidden>
            {[0, 1, 2].map((d) => (
              <span key={d} className="size-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${d * 150}ms` }} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ── Pricing teaser — links to /pricing (prices come from admin-gated
// configKeys there; a public page must NEVER call an admin-gated
// function, so no configKeys query here — honest copy only). ──────────
function PricingTeaser({ authed }: { authed: boolean }) {
  const { t } = useTranslation(["landing", "common"]);
  return (
    <section className="relative mx-auto w-full max-w-6xl px-4 py-24 sm:px-6">
      <SectionHeading
        eyebrow={t("landing:cta.eyebrow")}
        eyebrowIcon={Star}
        title={<>Simple, honest <span className="text-gradient">pricing</span></>}
        lede="One premium plan, priced for Ethiopia. Pay with TeleBirr, no auto-renewal, 48-hour refund promise."
      />
      <Reveal className="mt-10 flex justify-center" delay={120}>
        <div className="glass-panel flex w-full max-w-md flex-col items-center gap-5 rounded-3xl p-8 text-center">
          <div className="font-display text-4xl font-semibold tracking-tight">
            Premium, for Ethiopia
          </div>
          <div className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
            ETB · flexible durations · no auto-renewal
          </div>
          <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
            <li className="inline-flex items-center gap-2"><Check className="size-4 text-emerald-400" aria-hidden /> Full library + AI tutor + mock exams</li>
            <li className="inline-flex items-center gap-2"><Check className="size-4 text-emerald-400" aria-hidden /> Flexible durations — 1, 3, 6 or 12 months</li>
            <li className="inline-flex items-center gap-2"><Check className="size-4 text-emerald-400" aria-hidden /> 15 free tutor messages a day, forever, on free</li>
          </ul>
          <SignatureCTA to="/pricing" className="mt-2">
            See current pricing
          </SignatureCTA>
        </div>
      </Reveal>
    </section>
  );
}

// ── Testimonials — REAL submissions only ────────────────────────────────
function Testimonials() {
  const { t } = useTranslation(["landing", "common"]);
  const testimonials = useQuery(api.testimonials.listFeaturedPublic);
  const items = testimonials ?? [];
  return (
    <section className="relative mx-auto w-full max-w-6xl px-4 py-24 sm:px-6">
      <SectionHeading
        eyebrow="Testimonials"
        eyebrowIcon={MessageSquareText}
        title={t("landing:testimonials.subtitle")}
        lede="Real words from real students. Nothing here is invented — every quote was submitted and approved through the app."
      />
      {items.length === 0 ? (
        <Reveal className="mt-10">
          <div className="glass-panel mx-auto max-w-xl rounded-3xl p-8 text-center">
            <Star className="mx-auto size-6 text-amber-300" aria-hidden />
            <p className="mt-3 font-semibold">No featured stories yet</p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Students can share their experience from the app — the first approved story will appear right here.
            </p>
          </div>
        </Reveal>
      ) : (
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.slice(0, 6).map((item, i) => (
            <Reveal key={String((item as { _id?: string })._id ?? i)} delay={i * 60}>
              <figure className="glass-panel flex h-full flex-col gap-3 rounded-2xl p-6">
                <div className="flex gap-0.5" aria-hidden>
                  {Array.from({ length: Math.max(1, Math.min(5, (item as { starRating?: number }).starRating ?? 5)) }).map((_, s) => (
                    <Star key={s} className="size-3.5 fill-amber-300 text-amber-300" />
                  ))}
                </div>
                <blockquote className="text-sm leading-relaxed text-foreground/85">“{(item as { messageText?: string }).messageText}”</blockquote>
                <figcaption className="mt-auto font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                  {(item as { submitterName?: string }).submitterName}
                  {(item as { roleLabel?: string }).roleLabel ? ` · ${(item as { roleLabel?: string }).roleLabel}` : ""}
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      )}
    </section>
  );
}

// ── Founder quote ───────────────────────────────────────────────────────
function FounderQuote() {
  return (
    <section className="relative mx-auto w-full max-w-4xl px-4 py-24 sm:px-6">
      <Reveal>
        <figure className="relative rounded-3xl border border-amber-400/20 bg-amber-400/[0.05] p-8 sm:p-12">
          <div className="pattern-meskel absolute inset-0 rounded-3xl" aria-hidden />
          <blockquote className="relative">
            <p className="hero-display text-2xl sm:text-3xl">
              “I'm Joseph James, 18 years old, Ethiopian. I built Learnyx so the
              exam room would stop being a surprise — for every student, in
              every region, on every phone.”
            </p>
            <figcaption className="mt-5 flex items-center gap-3">
              <img src={logo} alt="" className="size-10 rounded-xl" />
              <div>
                <div className="text-sm font-bold">Joseph James — “JJ”</div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  Founder & developer · Addis Ababa
                </div>
              </div>
            </figcaption>
          </blockquote>
        </figure>
      </Reveal>
    </section>
  );
}

// ── Default export ──────────────────────────────────────────────────────
export default function Landing() {
  const { isAuthenticated, isLoading } = useAuth();
  const authed = !isLoading && isAuthenticated;
  const { t } = useTranslation(["landing", "common", "footer"]);
  const { enabled: schoolFeatureEnabled } = useSchoolFeatureEnabled();
  const announcements = useQuery(api.marketing.getActiveAnnouncements, {});

  // The companion features array is translated as a whole via
  // returnObjects (same pattern as the previous page) — i18next cannot
  // index arrays with `features.${i}` key paths.
  const companionFeatures = t("landing:companion.features", {
    returnObjects: true,
    defaultValue: [],
  }) as Array<{ title: string; description: string }>;

  // ── Cinematic nav wiring ────────────────────────────────────────────
  // "How it works" now uses its own nav key (landing:nav.howItWorks —
  // "How it works", all 4 languages) instead of the lowercase section
  // eyebrow. About comes from footer:links.about (already localized).
  const navLinks = useMemo<CinematicNavLink[]>(
    () => [
      {
        key: "features",
        label: t("landing:nav.features"),
        href: "#companion",
        anchor: true,
        mega: "features",
      },
      {
        key: "library",
        label: t("landing:nav.library"),
        href: "#library",
        anchor: true,
        mega: "library",
      },
      {
        key: "how",
        label: t("landing:nav.howItWorks"),
        href: "#how",
        anchor: true,
      },
      {
        key: "about",
        label: t("footer:links.about"),
        href: "/about",
      },
    ],
    [t],
  );

  // Mega-menu panels — live previews built from the same DS primitives
  // and fixture copy as the hero cards. All labels are localized keys.
  const megaPanels = useMemo(
    () => ({
      features: (
        <div className="grid gap-3 sm:grid-cols-[1.3fr_1fr]">
          <div className="grid gap-1.5">
            {companionFeatures.slice(0, 4).map((f, i) => {
              const Icon = COMPANION_ICONS[i];
              if (!Icon) return null;
              return (
                <div
                  key={f.title}
                  className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-white/[0.03] px-3 py-2"
                >
                  <Icon className="size-3.5 shrink-0 text-amber-300" aria-hidden />
                  <span className="truncate text-xs font-semibold">{f.title}</span>
                </div>
              );
            })}
          </div>
          <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-white/[0.03] p-3">
            <div className="rounded-lg border border-border/60 bg-white/[0.04] px-2.5 py-2 text-[11px] leading-snug text-foreground/85 [display:-webkit-box] [-webkit-line-clamp:4] [-webkit-box-orient:vertical] overflow-hidden">
              {DEMO_SCRIPT[1].text}
            </div>
            <a
              href="#companion"
              className="mt-auto inline-flex items-center gap-1 text-xs font-bold text-amber-300 transition-colors hover:text-amber-200"
            >
              {t("landing:companion.sectionTitle1")} {t("landing:companion.sectionTitle2")}
              <ChevronRight className="size-3.5" aria-hidden />
            </a>
          </div>
        </div>
      ),
      library: (
        <div className="grid gap-3 sm:grid-cols-[1.3fr_1fr]">
          <div className="grid gap-1.5">
            {STREAMS[0].subjects.slice(0, 3).map((s) => (
              <div
                key={s.slug}
                className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-white/[0.03] px-3 py-2"
              >
                <s.icon className="size-3.5 shrink-0 text-amber-300" aria-hidden />
                <span className="flex-1 truncate text-xs font-semibold">{s.name}</span>
                <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-amber-300">
                  {t("landing:libraryTypes.textbook")}
                </span>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-1.5 rounded-xl border border-border/60 bg-white/[0.03] p-3">
            {([
              "textbook",
              "pastExam",
              "worksheet",
              "studentGuide",
              "teacherGuide",
            ] as const).map((k) => (
              <span
                key={k}
                className="rounded-lg border border-border/50 bg-white/[0.02] px-2.5 py-1.5 text-[11px] font-semibold text-foreground/80"
              >
                {t(`landing:libraryTypes.${k === "pastExam" ? "pastExam" : k}`)}
              </span>
            ))}
            <a
              href="#library"
              className="mt-auto inline-flex items-center gap-1 pt-1 text-xs font-bold text-amber-300 transition-colors hover:text-amber-200"
            >
              {t("landing:libraryTypes.title")}
              <ChevronRight className="size-3.5" aria-hidden />
            </a>
          </div>
        </div>
      ),
    }),
    [companionFeatures, t],
  );

  // Sliding-highlight target: track which landing section owns the
  // viewport center so the nav highlight rests on the active item.
  const [activeKey, setActiveKey] = useState<string | undefined>(undefined);
  useEffect(() => {
    const map: Record<string, string> = {
      companion: "features",
      library: "library",
      how: "how",
    };
    const els = Object.keys(map)
      .map((id) => document.getElementById(id))
      .filter(Boolean) as HTMLElement[];
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActiveKey(map[e.target.id]);
        }
      },
      { rootMargin: "-40% 0px -50% 0px", threshold: 0 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <CinematicNav
        links={navLinks}
        megaPanels={megaPanels}
        activeKey={activeKey}
        ariaLabel="Main"
      />

      {/* Announcements — real, admin-managed, rotating */}
      {announcements && announcements.length > 0 ? (
        <div className="fixed inset-x-0 top-16 z-40 flex justify-center px-4">
          <div className="glass-chip max-w-full truncate rounded-full px-4 py-1.5 text-xs font-medium text-foreground/90">
            <span className="font-semibold">{announcements[0].title}</span>
            {announcements[0].body ? (
              <span className="opacity-80"> — {announcements[0].body}</span>
            ) : null}
          </div>
        </div>
      ) : null}

      <AffiliateWelcomeStrip />

      <Hero authed={authed} />

      {/* How it works — the narrative */}
      <section id="how" className="relative mx-auto w-full max-w-6xl scroll-mt-24 px-4 py-24 sm:px-6">
        <SectionHeading
          eyebrow={t("landing:howItWorks.eyebrow")}
          eyebrowIcon={Compass}
          eyebrowTone="forest"
          title={t("landing:howItWorks.title")}
          lede={t("landing:howItWorks.subtitle")}
        />
        <div className="mt-14 grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((n, i) => (
            <Reveal key={n} delay={i * 110}>
              <div className="glass-panel group relative h-full overflow-hidden rounded-2xl p-7">
                <span className="font-display text-6xl font-semibold text-amber-300/25 transition-colors duration-300 group-hover:text-amber-300/45">
                  0{n}
                </span>
                <h3 className="mt-2 text-lg font-bold">{t(`landing:howItWorks.step${n}.title`)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {t(`landing:howItWorks.step${n}.description`)}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Streams */}
      <section id="streams" className="relative mx-auto w-full max-w-6xl scroll-mt-24 px-4 py-24 sm:px-6">
        <SectionHeading
          eyebrow={t("landing:streams.eyebrow")}
          eyebrowIcon={Layers}
          eyebrowTone="teal"
          title={t("landing:streams.title")}
          lede={t("landing:streams.subtitle")}
        />
        <div className="mt-14 grid gap-4 md:grid-cols-2">
          {STREAMS.map((stream, i) => (
            <Reveal key={stream.stream} delay={i * 120}>
              <div className="glass-panel h-full rounded-3xl p-7">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-2xl font-semibold">{stream.name}</h3>
                  <span className="rounded-full border border-border/70 bg-white/[0.04] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    {t(stream.stream === "natural" ? "landing:streams.natural" : "landing:streams.social")}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{stream.description}</p>
                <div className="mt-6 flex flex-wrap gap-2">
                  {stream.subjects.map((s) => (
                    <span
                      key={s.slug}
                      title={s.shared ? t("landing:streams.common") : undefined}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold",
                        s.shared
                          ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                          : "border-border/70 bg-white/[0.03] text-foreground/80",
                      )}
                    >
                      <s.icon className="size-3.5" aria-hidden /> {s.name}
                      {s.shared ? <span className="font-mono text-[9px] uppercase tracking-wider opacity-70">· both</span> : null}
                    </span>
                  ))}
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Library */}
      <section id="library" className="relative mx-auto w-full max-w-6xl scroll-mt-24 px-4 py-24 sm:px-6">
        <SectionHeading
          eyebrow={t("landing:libraryTypes.eyebrow")}
          eyebrowIcon={BookOpen}
          title={t("landing:libraryTypes.title")}
          lede={t("landing:libraryTypes.subtitle")}
        />
        {/* Honest static stats */}
        <Reveal className="mt-12" delay={80}>
          <div className="glass-panel grid grid-cols-2 gap-px overflow-hidden rounded-3xl sm:grid-cols-4">
            {STATS.map((s) => (
              <div key={s.label} className="flex flex-col items-center gap-1 p-6 text-center">
                <span className="hero-display text-4xl text-gradient">{s.value}</span>
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">{s.label}</span>
              </div>
            ))}
          </div>
        </Reveal>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CONTENT_TYPES.map((type, i) => (
            <Reveal key={type.type} delay={i * 70}>
              <div className="glass-panel h-full rounded-2xl p-6 transition-transform duration-300 hover:-translate-y-0.5">
                <div className="inline-flex size-10 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-400/10 text-amber-300">
                  <type.icon className="size-5" aria-hidden />
                </div>
                <h3 className="mt-4 font-bold">{t(`landing:libraryTypes.${type.type === "past_exam" ? "pastExam" : type.type}`)}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{type.description}</p>
              </div>
            </Reveal>
          ))}
          <Reveal delay={350}>
            <div className="flex h-full flex-col items-start justify-center gap-3 rounded-2xl border border-dashed border-border p-6">
              <p className="text-sm font-semibold">See exactly what's inside —</p>
              <p className="text-xs text-muted-foreground">the live coverage matrix, real counts, no marketing gloss.</p>
              <GhostCTA to="/coverage" size="md">{t("landing:hero.coverageCta")} {t("landing:hero.coverageCta2")} {t("landing:hero.coverageCta3")}</GhostCTA>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Companion — the 13-tool system */}
      <section id="companion" className="relative mx-auto w-full max-w-6xl scroll-mt-24 px-4 py-24 sm:px-6">
        <SectionHeading
          eyebrow={t("landing:companion.eyebrow")}
          eyebrowIcon={Wand2}
          eyebrowTone="plum"
          title={<>{t("landing:companion.sectionTitle1")} <span className="text-gradient">{t("landing:companion.sectionTitle2")}</span></>}
          lede={t("landing:companion.sectionSubtitle")}
        />
        <div className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {COMPANION_TAGS.map((tag, i) => {
            const Icon = COMPANION_ICONS[i];
            const feat = companionFeatures[i];
            if (!feat) return null;
            return (
              <Reveal key={tag} delay={(i % 3) * 60}>
                <div className="glass-panel group flex h-full flex-col gap-2 rounded-2xl p-5">
                  <div className="flex items-center gap-3">
                    <div className="inline-flex size-9 items-center justify-center rounded-lg border border-border/70 bg-white/[0.04] text-foreground transition-colors duration-300 group-hover:border-amber-400/40 group-hover:text-amber-300">
                      <Icon className="size-4" aria-hidden />
                    </div>
                    <h3 className="text-sm font-bold">{feat.title}</h3>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {feat.description}
                  </p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* AI Tutor demo */}
      <section className="relative mx-auto w-full max-w-6xl px-4 py-24 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <SectionHeading
            align="start"
            eyebrow={t("landing:companion.aiTutor.title")}
            eyebrowIcon={Brain}
            eyebrowTone="forest"
            title={<>{t("landing:companion.sectionTitle1")}<br />{t("landing:companion.aiTutor.title")}</>}
            lede={t("landing:companion.aiTutor.description")}
          />
          <Reveal className="flex justify-center lg:justify-end" delay={120}>
            <TutorDemo />
          </Reveal>
        </div>
      </section>

      {/* Mock engine + gamification — honest copy */}
      <section className="relative mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-4 md:grid-cols-2">
          <Reveal>
            <div className="glass-panel h-full rounded-3xl p-8">
              <Eyebrow icon={Timer} tone="terracotta">Mock engine</Eyebrow>
              <h3 className="hero-display mt-4 text-2xl">Rehearse the real thing</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Full national-format mock exams with a server-authoritative
                timer, section-by-section flow, and results intelligence that
                routes every mistake into your revision queue.
              </p>
              <ul className="mt-5 flex flex-col gap-2 text-sm">
                {["Timed CBT that survives page reloads", "Real blueprint selection per stream", "Every wrong answer lands in the Mistake Lab"].map((li) => (
                  <li key={li} className="inline-flex items-center gap-2 text-muted-foreground">
                    <Check className="size-4 text-emerald-400" aria-hidden /> {li}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
          <Reveal delay={110}>
            <div className="glass-panel h-full rounded-3xl p-8">
              <Eyebrow icon={Trophy} tone="gold">Honest motivation</Eyebrow>
              <h3 className="hero-display mt-4 text-2xl">Streaks, not guilt trips</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                XP, streaks and achievements celebrate real work — no fake
                urgency, no guilt-trip copy, no invented statistics. When
                there's no data, you see a quiet empty state instead of a
                made-up number.
              </p>
              <ul className="mt-5 flex flex-col gap-2 text-sm">
                {["XP only from real sessions and correct answers", "Achievements show their requirements up front", "Daily challenge resets fairly — same for everyone"].map((li) => (
                  <li key={li} className="inline-flex items-center gap-2 text-muted-foreground">
                    <Check className="size-4 text-emerald-400" aria-hidden /> {li}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Squads */}
      <section className="relative mx-auto w-full max-w-6xl px-4 py-24 sm:px-6">
        <div className="pattern-meskel relative overflow-hidden rounded-3xl border border-border/70 p-8 sm:p-12">
          <div className="grain absolute inset-0" aria-hidden />
          <div className="relative grid items-center gap-8 lg:grid-cols-2">
            <div>
              <Eyebrow icon={Users} tone="teal">Squads</Eyebrow>
              <h2 className="hero-display mt-4 text-3xl">Study together, even miles apart</h2>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">
                Create a squad, share a code, and get live video rooms, squad
                chat, leaderboards, weekly battles and a shared exam-prep
                feed — aggregate stats only, so studying stays friendly.
              </p>
              <div className="mt-6">
                <GhostCTA to={authed ? "/groups" : "/auth?returnTo=%2Fgroups"} size="md">
                  Start a squad
                </GhostCTA>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { icon: Users, label: "Live video rooms" },
                { icon: MessageSquareText, label: "Squad chat + voice notes" },
                { icon: Trophy, label: "Weekly battles" },
                { icon: TrendingUp, label: "Aggregate leaderboards" },
              ].map((f) => (
                <div key={f.label} className="glass-chip flex items-center gap-3 rounded-2xl p-4">
                  <f.icon className="size-4 text-teal-300" aria-hidden />
                  <span className="text-sm font-semibold">{f.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <PricingTeaser authed={authed} />
      <Testimonials />
      <FounderQuote />

      {/* Schools — feature gated */}
      {schoolFeatureEnabled ? (
        <section className="relative mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
          <Reveal>
            <div className="glass-panel flex flex-col items-start gap-5 rounded-3xl p-8 sm:flex-row sm:items-center sm:justify-between sm:p-10">
              <div>
                <Eyebrow icon={GraduationCap} tone="forest">For schools</Eyebrow>
                <h2 className="hero-display mt-3 text-2xl">Bring a whole class on board</h2>
                <p className="mt-2 max-w-xl text-sm text-muted-foreground">
                  Directors onboard classes with seat licenses. Teachers see
                  aggregate progress only — never an individual student's data.
                </p>
              </div>
              <GhostCTA to="/for-schools" size="md">Learn more</GhostCTA>
            </div>
          </Reveal>
        </section>
      ) : null}

      {/* Final CTA */}
      <section className="relative mx-auto w-full max-w-6xl px-4 py-24 sm:px-6">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl border border-amber-400/25 bg-gradient-to-br from-amber-400/[0.08] via-transparent to-emerald-400/[0.08] p-10 text-center sm:p-16">
            <div className="pattern-meskel absolute inset-0" aria-hidden />
            <div className="relative flex flex-col items-center gap-5">
              <Eyebrow icon={Sparkles}>{t("landing:cta.eyebrow")}</Eyebrow>
              <h2 className="hero-display max-w-2xl text-3xl sm:text-5xl">
                {t("landing:cta.title1")} <span className="text-gradient">{t("landing:cta.title2")}</span>
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                {t("landing:cta.subtitle")}
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-3">
                <SignatureCTA to={authed ? "/dashboard" : "/auth"} size="lg">
                  {authed ? t("landing:nav.openApp") : t("landing:cta.primary")}
                </SignatureCTA>
                <GhostCTA to="/pricing">{t("landing:cta.secondary")}</GhostCTA>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      <SiteFooter />
    </div>
  );
}
