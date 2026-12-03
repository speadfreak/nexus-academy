// FAQ page — real, honest answers to genuine questions.
//
// Reuses language consistent with the existing Terms/Privacy pages.
// Each Q&A is a real, substantial answer — not a stub.
//
// MERIDIAN upgrade (frontend-rebuild round 2): chevron-collapsing rows
// (pure CSS via details/summary + group-open), Reveal stagger, and a
// quiet "still have questions?" hand-off to /contact. All Q&A copy is
// unchanged; no i18n keys existed on this page and none were removed.

import { ChevronDown, HelpCircle, Mail } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MarketingLayout } from "@/components/MarketingLayout";
import { GhostCTA, Reveal } from "@/components/ds";

const FAQS = [
  {
    q: "Is Learnyx really free?",
    a: "Yes — there's a free forever tier. You get 15 AI tutor messages per day, weekly quizzes, the full library (textbooks, past exams, worksheets), flashcards, and access to study groups. The premium tier adds unlimited AI, full-length mock exams, the Aptitude Hub, and longer AI tutor responses. You can use the free tier as long as you want — it's not a trial.",
  },
  {
    q: "How does payment work?",
    a: "Premium subscriptions are manual — you pay via TeleBirr or M-Pesa to a phone number we show on the /upgrade page, then upload your payment proof. An admin reviews it (usually within 24 hours) and your premium access is activated. No card required, no auto-renewal — you only pay for the period you choose (1, 3, 6, or 12 months).",
  },
  {
    q: "Is my data safe?",
    a: "We store your account (email, display name, study progress) on Convex — a serverless database built by ex-Firebase engineers. Files (PDFs) are stored on Cloudflare R2. We never sell your data, never run third-party tracking on the study pages, and never share your reading history with anyone. Read the full Privacy Policy for what we collect and why.",
  },
  {
    q: "What if the AI tutor gives a wrong answer?",
    a: "The AI can make mistakes — it's a tool, not an oracle. Always cross-check important answers against your textbook or ask your teacher. We use the best available models (Groq + Gemini) and tune prompts for accuracy, but no AI is 100% correct. If you notice a wrong answer, you can report it via the Help menu and we'll look into the underlying prompt.",
  },
  {
    q: "What if I'm not happy with premium?",
    a: "If you report an issue within 7 days of premium activation and we can't resolve it, we'll extend your access as goodwill. We don't auto-refund (since payments are manual and reviewed case-by-case), but we treat unfair situations seriously. Reach out via the Contact page.",
  },
  {
    q: "Which grades and subjects do you cover?",
    a: "Grades 9–12, both Natural Science and Social Science streams. Subjects include English, Mathematics, Amharic, IT, Citizenship, SAT, Physics, Chemistry, Biology, Agriculture, History, Geography, and Economics. Every subject has the full textbook library, past exams, and worksheets. AI tutor, quizzes, and flashcards work for every subject.",
  },
  {
    q: "Is the platform available in Amharic / Afaan Oromoo / Tigrigna?",
    a: "We're rolling out multi-language support. English is fully available now. Amharic translations are in review. Afaan Oromoo and Tigrigna are preview translations — usable, but we recommend native-speaker review before relying on them for exams. Use the language switcher in the top nav (when enabled by the admin) to switch.",
  },
  {
    q: "Can I use Learnyx offline?",
    a: "PDFs in the library are streamed from Cloudflare R2 — they need an internet connection to load the first time. Once a PDF is open in the reader, you can keep reading without a connection as long as you don't reload. AI features (tutor, mock exams, quizzes) require a live connection.",
  },
];

export default function FaqPage() {
  const { t } = useTranslation(["pages"]);
  const tx = (key: string, defaultValue: string) =>
    t(`pages:faq.${key}`, { defaultValue }) as string;

  return (
    <MarketingLayout
      eyebrow="FAQ"
      eyebrowIcon={HelpCircle}
      eyebrowColor="sky"
      title={<>Frequently asked <span className="text-gradient">questions</span></>}
      subtitle="Real answers to the questions students actually ask."
    >
      <div className="flex flex-col gap-3">
        {FAQS.map((item, idx) => (
          <Reveal key={item.q} delay={Math.min(idx * 30, 150)}>
            <details className="glass-panel group rounded-xl p-4 transition-colors sm:p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold transition-colors marker:hidden hover:text-amber-300 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0">{item.q}</span>
                <ChevronDown
                  className="size-4 shrink-0 text-muted-foreground transition-transform duration-300 group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {item.a}
              </p>
            </details>
          </Reveal>
        ))}
      </div>

      {/* Hand-off — one honest action, no fake chat widget */}
      <Reveal delay={60}>
        <div className="glass-panel flex flex-col items-center gap-3 rounded-2xl p-6 text-center">
          <Mail className="size-5 text-amber-300" aria-hidden />
          <p className="hero-display text-xl">{tx("stillTitle", "Still have questions?")}</p>
          <p className="max-w-md text-sm text-muted-foreground">
            {tx(
              "stillBody",
              "We read everything — ask us directly and a human will answer.",
            )}
          </p>
          <GhostCTA to="/contact" size="md" className="mt-1">
            {tx("stillCta", "Contact the team")}
          </GhostCTA>
        </div>
      </Reveal>
    </MarketingLayout>
  );
}
