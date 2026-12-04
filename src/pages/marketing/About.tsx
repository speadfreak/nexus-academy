// About page — founder story, mission, values.
//
// Written to feel personal and authentic (matching the user's brief),
// not corporate. The story of Joseph James building Learnyx while
// preparing for his own national exams. Honest about what the platform
// is — not a corporate product, but the tool he wished he'd had.
//
// MERIDIAN upgrade (frontend-rebuild round 2): editorial founder card
// with a Fraunces pull-quote and the shimmering "Built by Joseph James"
// credit, Reveal-based sections, token-based value cards. All copy is
// unchanged.

import { Heart, Lightbulb, Shield, Sparkles } from "lucide-react";
import { MarketingLayout } from "@/components/MarketingLayout";
import { Eyebrow, Reveal } from "@/components/ds";

const VALUES = [
  {
    icon: Shield,
    title: "Honesty",
    body: "No fabricated testimonials. No fake stats. No fake 'AI-generated' study tips that are just marketing. What we say, we can prove.",
  },
  {
    icon: Heart,
    title: "Accessibility",
    body: "The free tier is genuinely useful, not a demo. A student who can't pay should never lose access to all AI help — that's why we keep a 15-message/day free tier forever.",
  },
  {
    icon: Lightbulb,
    title: "Transparency",
    body: "Our Terms, Privacy Policy, and pricing are written in plain language. No dark patterns, no hidden trial timers, no auto-renewals you can't cancel.",
  },
] as const;

export default function AboutPage() {
  return (
    <MarketingLayout
      eyebrow="About"
      eyebrowIcon={Sparkles}
      title={<>About <span className="text-gradient">Learnyx Academy ET</span></>}
      subtitle="Built in Ethiopia, for Ethiopia."
    >
      {/* ── Founder — editorial card with the JJ credit ── */}
      <Reveal>
        <section className="glass-panel relative overflow-hidden rounded-3xl p-6 sm:p-8">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-amber-400/[0.08] blur-[80px]"
          />
          <div className="relative">
            <Eyebrow>The founder</Eyebrow>
            <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="hero-display text-3xl tracking-tight sm:text-4xl">Joseph James</h2>
              <p className="type-caption font-bold uppercase tracking-[0.16em] text-muted-foreground">
                18 years old · Ethiopian developer · Addis Ababa
              </p>
            </div>

            {/* Pull-quote — Fraunces, the page's signature line */}
            <blockquote className="mt-5 border-l-2 border-amber-400/50 pl-4 sm:pl-5">
              <p className="hero-display text-xl leading-snug text-foreground/90 sm:text-2xl">
                Learnyx Academy ET started as a single question — why does preparing
                for the EHEEE feel so lonely?
              </p>
            </blockquote>

            <p className="mt-4 text-base leading-relaxed text-muted-foreground">
              I'm Joseph. I built Learnyx while preparing for my own national exams.
              The textbooks were heavy, the past papers were scattered, and the few
              apps that existed were either in English with no Ethiopian context or
              so full of ads that studying became impossible. I wanted a single
              tool that felt like a friend who already knew the syllabus — and
              that's what Learnyx is.
            </p>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              Every feature on this platform was built because I needed it during
              my own exam prep: the AI tutor that never gets tired of explaining
              photosynthesis at midnight, the mock exams that score themselves,
              the flashcards that remember what I forget. It's not a corporate
              product. It's the tool I wish I'd had.
            </p>

            {/* Credit — the required "Built by Joseph James" line */}
            <div className="footer-dev-glow mt-6 inline-flex w-fit items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/[0.07] px-3 py-1.5">
              <span className="footer-shimmer font-semibold text-amber-300">
                Built by Joseph James
              </span>
            </div>
          </div>
        </section>
      </Reveal>

      {/* ── Mission ── */}
      <Reveal delay={60}>
        <section className="glass-panel rounded-3xl p-6 sm:p-8">
          <Eyebrow tone="forest">Our mission</Eyebrow>
          <h2 className="hero-display mt-4 text-2xl tracking-tight sm:text-3xl">
            Every Ethiopian student deserves a fair shot.
          </h2>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Every Ethiopian student — regardless of school, region, or family
            income — deserves a fair shot at the EHEEE. We make the best
            exam-prep tools free for as many students as possible, and keep the
            premium tier priced honestly so it stays within reach.
          </p>
        </section>
      </Reveal>

      {/* ── Values ── */}
      <Reveal delay={80}>
        <section className="glass-panel rounded-3xl p-6 sm:p-8">
          <Eyebrow tone="teal">What we stand for</Eyebrow>
          <h2 className="hero-display mt-4 text-2xl tracking-tight sm:text-3xl">
            Three principles, no exceptions.
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {VALUES.map((value) => (
              <div
                key={value.title}
                className="rounded-2xl border border-border/70 bg-transparent p-5 transition-colors hover:border-amber-400/30"
              >
                <div className="flex size-10 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300">
                  <value.icon className="size-5" aria-hidden />
                </div>
                <p className="mt-3 font-display text-lg font-semibold">{value.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {value.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      </Reveal>
    </MarketingLayout>
  );
}
