// Tools page — directory of every platform capability.
//
// Each tool links to its real feature page inside the app — good for
// internal navigation and honest self-description.
//
// MERIDIAN upgrade (frontend-rebuild round 2): icon tiles, transform-only
// hover, gold premium chips, Reveal stagger. Tool copy + hrefs unchanged.

import {
  BookOpen,
  Brain,
  CalendarDays,
  ClipboardList,
  Compass,
  Focus,
  Layers,
  Target,
  TrendingUp,
  Users,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router";
import { MarketingLayout } from "@/components/MarketingLayout";
import { Reveal } from "@/components/ds";

interface Tool {
  icon: LucideIcon;
  title: string;
  description: string;
  href: string;
  premium?: boolean;
}

const TOOLS: Tool[] = [
  {
    icon: BookOpen,
    title: "Textbook Library",
    description: "Every textbook, past exam, and worksheet — organized by subject, grade, and unit. Search, bookmark, and read in-app with the PDF reader.",
    href: "/library",
  },
  {
    icon: Wand2,
    title: "Digital Past Exams",
    description: "Every past paper plays like a real digital exam — navigator, flags, highlights, read-aloud accessibility, instant Practice scoring and a strict Exam clock. Papers are converted to digital before you even open them: zero wait, always ready.",
    href: "/exam-prep",
  },
  {
    icon: Brain,
    title: "AI Tutor",
    description: "Ask any question, get an answer in seconds. Grounded in the Ethiopian curriculum. 15 free messages/day, unlimited on premium.",
    href: "/tutor",
  },
  {
    icon: Layers,
    title: "Smart Flashcards",
    description: "Generate decks from any textbook page while you read. Smart Spaced Repetition schedules each card. Weakness Hunter finds what you forget. Exam Attack tests under pressure.",
    href: "/flashcards",
  },
  {
    icon: Target,
    title: "AI Study Commander",
    description: "Tell Learnyx your exam date and study time. It builds a week-by-week roadmap, tracks if you're on track, and reorganizes if you fall behind.",
    href: "/plans",
    premium: true,
  },
  {
    icon: CalendarDays,
    title: "Calendar — Student Command Center",
    description: "Today's Mission shows what to study and for how long. Exam countdown ticks to your next test. Study blocks from your AI plan land here automatically.",
    href: "/calendar",
  },
  {
    icon: BookOpen,
    title: "Notes — AI Knowledge Vault",
    description: "Write messy notes, tap Enhance, and the AI restructures them. Ask My Notes searches everything you've written. Turn any note into flashcards.",
    href: "/notes",
  },
  {
    icon: ClipboardList,
    title: "Mock Exams",
    description: "AI generates ~340 original questions across all 6 EHEEE subjects — 50 min per section, no pausing, auto-graded per subject.",
    href: "/mock-exam",
    premium: true,
  },
  {
    icon: Compass,
    title: "Aptitude Hub",
    description: "SAT-style reasoning practice with a brain-map showing mastery. Adaptive practice nodes + full aptitude mock + vocabulary deck.",
    href: "/aptitude",
    premium: true,
  },
  {
    icon: Users,
    title: "Study Groups",
    description: "Private rooms with a shared invite code — live video rooms, group chat, and a weekly leaderboard ranking real study effort.",
    href: "/groups",
  },
  {
    icon: Focus,
    title: "Focus Mode",
    description: "Distraction-free study sessions with built-in timer. Music player syncs to your focus state — deep ambient during work, calm during breaks.",
    href: "/focus",
  },
  {
    icon: TrendingUp,
    title: "Journey",
    description: "Real progress charts, quiz trends, and topic connections across your subjects. No vanity metrics — just where you actually are.",
    href: "/journey",
  },
];

export default function ToolsPage() {
  return (
    <MarketingLayout
      eyebrow="Tools"
      eyebrowIcon={Layers}
      eyebrowColor="emerald"
      title={<>An adaptive learning <span className="text-gradient">engine.</span></>}
      subtitle="Every piece feeds the next — read a textbook, generate flashcards, track your memory, attack your weaknesses, and let the AI plan your next move."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {TOOLS.map((tool, idx) => (
          <Reveal key={tool.title} delay={Math.min(idx * 40, 200)}>
            <Link
              to={tool.href}
              className="group flex h-full flex-col gap-2.5 rounded-2xl border border-border/70 bg-transparent p-4 transition-[border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-amber-400/40 sm:p-5"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300 transition-colors group-hover:bg-amber-400/15">
                  <tool.icon className="size-4.5" aria-hidden />
                </div>
                <p className="min-w-0 text-sm font-bold">{tool.title}</p>
                {tool.premium && (
                  <span className="ml-auto shrink-0 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-mono text-[9px] font-bold tracking-wider text-amber-300">
                    PREMIUM
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {tool.description}
              </p>
            </Link>
          </Reveal>
        ))}
      </div>
    </MarketingLayout>
  );
}
