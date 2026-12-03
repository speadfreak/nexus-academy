// ═══════════════════════════════════════════════════════════════════════
// BookTile — the library's book-cover card (MERIDIAN redesign).
//
// Same backend interactions as the Round-1 tile (open w/ premium gate,
// bookmark toggle, tutor deep-link, quick-check quiz) with a rebuilt
// cover: editorial subject palettes, spine, glyph, meta chips, and the
// honest lock state for premium items.
//
// PERFORMANCE: memoized with stable callbacks from the parent — hover or
// typing in the parent must never re-render 200 tiles.
// ═══════════════════════════════════════════════════════════════════════

import { memo, useCallback, useRef } from "react";
import { Link } from "react-router";
import {
  Atom,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  CalendarDays,
  ClipboardList,
  Crown,
  GraduationCap,
  HelpCircle,
  History,
  Languages,
  Leaf,
  Lock,
  MessageSquare,
  Microscope,
  Presentation,
  TrendingUp,
  Globe2,
  Calculator,
} from "lucide-react";
import type { ContentItemWithSubject } from "@/convex/content";
import { CONTENT_TYPE_LABELS } from "@/convex/constants";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/* ── Subject glyph map ────────────────────────────────────────────────── */
const SUBJECT_GLYPHS: Record<string, typeof Atom> = {
  physics: Atom,
  chemistry: Microscope,
  biology: Leaf,
  mathematics: Calculator,
  english: Languages,
  history: History,
  geography: Globe2,
  economics: TrendingUp,
  "scholastic-aptitude-test": GraduationCap,
};

const TYPE_STYLES: Record<string, { icon: typeof BookOpen; classes: string }> = {
  textbook: { icon: BookOpen, classes: "bg-indigo-400/12 text-indigo-300" },
  past_exam: { icon: CalendarDays, classes: "bg-teal-400/12 text-teal-300" },
  worksheet: { icon: ClipboardList, classes: "bg-violet-400/12 text-violet-300" },
  student_guide: { icon: GraduationCap, classes: "bg-teal-400/12 text-teal-300" },
  teacher_guide: { icon: Presentation, classes: "bg-amber-400/12 text-amber-300" },
};

/* ── Editorial cover palettes (self-colored objects — identical in both
      themes by design; spines get a light edge in light mode) ────────── */
const SUBJECT_COVERS: Record<string, { from: string; to: string; accent: string; text: string }> = {
  physics: { from: "#33250F", to: "#15140F", accent: "#D89A35", text: "text-amber-200" },
  chemistry: { from: "#1B3833", to: "#12201C", accent: "#5F9189", text: "text-teal-200" },
  biology: { from: "#2c4a2a", to: "#12200f", accent: "#8DA67D", text: "text-[#AEBF9F]" },
  mathematics: { from: "#2E2740", to: "#171026", accent: "#81749A", text: "text-[#9A8CB5]" },
  english: { from: "#402A26", to: "#261310", accent: "#A77B72", text: "text-[#C4A29A]" },
  history: { from: "#5e4a1f", to: "#261d0a", accent: "#fbbf24", text: "text-amber-200" },
  geography: { from: "#1f4d4d", to: "#121A18", accent: "#2dd4bf", text: "text-teal-200" },
  economics: { from: "#1A1720", to: "#16131A", accent: "#818cf8", text: "text-indigo-200" },
  "scholastic-aptitude-test": { from: "#2E2740", to: "#1e1026", accent: "#B788C9", text: "text-purple-200" },
};

function coverFor(subjectSlug: string) {
  return (
    SUBJECT_COVERS[subjectSlug] ?? {
      from: "#26221A",
      to: "#171511",
      accent: "#B9B2A4",
      text: "text-[#F4F0E7]",
    }
  );
}

/* ── Mouse-tracked perspective tilt (DOM-writes only — no re-render) ──── */
function useTilt(disabled?: boolean) {
  const ref = useRef<HTMLDivElement | null>(null);
  const hovering = useRef(false);
  const onMove = useCallback(
    (e: React.MouseEvent) => {
      if (disabled) return;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      el.style.transition = hovering.current
        ? "transform 120ms cubic-bezier(0.22,1,0.36,1)"
        : "transform 400ms cubic-bezier(0.22,1,0.36,1)";
      el.style.transform = `perspective(800px) rotateX(${(0.5 - y) * 7}deg) rotateY(${(x - 0.5) * 7}deg) scale3d(1.02,1.02,1.02)`;
    },
    [disabled],
  );
  const onLeave = useCallback(() => {
    hovering.current = false;
    const el = ref.current;
    if (!el) return;
    el.style.transition = "transform 400ms cubic-bezier(0.22,1,0.36,1)";
    el.style.transform = "perspective(800px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)";
  }, []);
  return {
    ref,
    onMove,
    onEnter: () => {
      hovering.current = true;
    },
    onLeave,
  };
}

export type BookTileProps = {
  item: ContentItemWithSubject;
  locked: boolean;
  bookmarked: boolean;
  onToggleBookmark: (item: ContentItemWithSubject) => void;
  onOpen: (item: ContentItemWithSubject) => void;
  onQuiz: (item: ContentItemWithSubject) => void;
};

function BookTileBase({ item, locked, bookmarked, onToggleBookmark, onOpen, onQuiz }: BookTileProps) {
  const tilt = useTilt();
  const style = TYPE_STYLES[item.contentType] ?? {
    icon: BookOpen,
    classes: "bg-[#B9B2A4]/12 text-[#B9B2A4]",
  };
  const cover = coverFor(item.subjectSlug);
  const GlyphIcon = SUBJECT_GLYPHS[item.subjectSlug] ?? BookOpen;
  const TypeIcon = style.icon;
  const typeLabel = CONTENT_TYPE_LABELS[item.contentType] ?? item.contentType;

  return (
    <div className="group flex flex-col gap-3">
      <div
        ref={tilt.ref}
        onMouseMove={tilt.onMove}
        onMouseEnter={tilt.onEnter}
        onMouseLeave={tilt.onLeave}
        className="relative will-change-transform"
        style={{ transformStyle: "preserve-3d" }}
      >
        {/* The cover is a div with button semantics — a real <button> here
            would nest the bookmark <button> inside it (invalid HTML, React
            hydration warning). role=button + keyboard handlers keep a11y. */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onOpen(item)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpen(item);
            }
          }}
          aria-label={`Open ${item.title}`}
          className={cn(
            "relative flex aspect-[3/4] w-full cursor-pointer flex-col justify-between overflow-hidden rounded-2xl text-left ring-1 transition-[box-shadow,transform] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            bookmarked ? "ring-2 ring-amber-400/55" : "ring-white/12",
          )}
          style={{
            background: `linear-gradient(165deg, ${cover.from} 0%, ${cover.to} 100%)`,
            boxShadow: bookmarked
              ? `0 0 16px rgba(230,167,46,0.18), 0 4px 20px -4px rgba(0,0,0,0.45), inset 0 1px 0 ${cover.accent}22`
              : `0 4px 20px -4px rgba(0,0,0,0.45), inset 0 1px 0 ${cover.accent}22`,
          }}
        >
          {/* texture */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              backgroundImage: `radial-gradient(circle at 30% 20%, ${cover.accent}14 0%, transparent 50%), radial-gradient(circle at 80% 80%, ${cover.accent}0f 0%, transparent 50%)`,
            }}
          />
          {/* hover light sweep — transform only */}
          <div
            aria-hidden
            className="pointer-events-none absolute -top-1/2 left-0 h-[200%] w-1/3 -translate-x-[250%] -rotate-12 bg-gradient-to-r from-transparent via-white/[0.08] to-transparent transition-transform duration-1000 ease-out group-hover:translate-x-[450%]"
          />
          {/* spine */}
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-white/30 via-white/15 to-white/5" />
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-[12px] w-px bg-white/10" />

          {/* top row */}
          <div className="flex items-start justify-between gap-2 p-3 pl-5">
            <span
              className={cn("flex size-8 items-center justify-center rounded-xl backdrop-blur-sm", style.classes)}
              title={typeLabel}
            >
              <TypeIcon className="size-4" aria-hidden />
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleBookmark(item);
              }}
              title={bookmarked ? "Remove from reading list" : "Save to reading list"}
              aria-label={bookmarked ? "Remove bookmark" : "Bookmark"}
              className={cn(
                "flex size-8 cursor-pointer items-center justify-center rounded-xl backdrop-blur-sm transition-colors",
                bookmarked
                  ? "bg-amber-400/30 text-amber-300 shadow-[0_0_10px_rgba(230,167,46,0.3)]"
                  : "bg-black/30 text-white/60 hover:bg-black/50 hover:text-white",
              )}
            >
              {bookmarked ? <BookmarkCheck className="size-4" aria-hidden /> : <Bookmark className="size-4" aria-hidden />}
            </button>
          </div>

          {/* center glyph */}
          <div className="pointer-events-none flex items-center justify-center" style={{ transform: "translateZ(18px)" }}>
            <div
              className="flex size-16 items-center justify-center rounded-2xl backdrop-blur-sm"
              style={{
                background: `linear-gradient(135deg, ${cover.accent}18, ${cover.accent}08)`,
                border: `1px solid ${cover.accent}1f`,
              }}
            >
              <GlyphIcon className="size-8 opacity-70" style={{ color: cover.accent }} strokeWidth={1.5} aria-hidden />
            </div>
          </div>

          {/* bottom meta */}
          <div className="px-3.5 pb-3.5 pl-5">
            <h3 className={cn("type-body line-clamp-2 font-bold leading-snug tracking-tight", cover.text)}>
              {item.title}
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span
                className="rounded-md px-2 py-0.5 type-caption font-bold uppercase tracking-wide"
                style={{ background: `${cover.accent}1f`, color: cover.accent }}
              >
                Grade {item.grade}
              </span>
              {item.examYear ? (
                <span className="rounded-md bg-black/40 px-2 py-0.5 type-caption font-bold text-white/75">
                  {item.examYear}
                </span>
              ) : null}
              {item.isPremium ? (
                <span className="flex items-center gap-1 rounded-md bg-amber-400/20 px-2 py-0.5 type-caption font-bold text-amber-200">
                  {locked ? <Lock className="size-2.5" aria-hidden /> : <Crown className="size-2.5" aria-hidden />}
                  Premium
                </span>
              ) : null}
              {item.sourceName ? (
                item.sourceUrl ? (
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title={`Official source: ${item.sourceName}`}
                    className="max-w-full truncate rounded-md border border-emerald-300/20 bg-emerald-300/10 px-2 py-0.5 type-caption font-semibold text-emerald-200 hover:bg-emerald-300/20"
                  >
                    Source: {item.sourceName}
                  </a>
                ) : (
                  <span className="max-w-full truncate rounded-md border border-emerald-300/20 bg-emerald-300/10 px-2 py-0.5 type-caption font-semibold text-emerald-200">
                    Source: {item.sourceName}
                  </span>
                )
              ) : null}
            </div>
          </div>

          {/* bookmark corner ribbon */}
          {bookmarked ? (
            <span aria-hidden className="pointer-events-none absolute right-0 top-0 border-l-[20px] border-t-[20px] border-l-transparent border-t-amber-400/80" />
          ) : null}

          {/* premium lock overlay — honest, with unlock hint */}
          {locked ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 backdrop-blur-[1px]">
              <div className="flex flex-col items-center gap-2">
                <div className="flex size-12 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
                  <Lock className="size-5" aria-hidden />
                </div>
                <span className="type-caption font-bold text-amber-200/90">Premium</span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* action row — Read / Tutor / Quick check */}
      <div className="flex items-center gap-1.5 px-1 sm:gap-2">
        <Button
          size="sm"
          variant="outline"
          className="h-9 min-w-0 flex-1 cursor-pointer gap-1.5 rounded-xl px-2 text-xs interactive-press sm:h-8"
          onClick={() => onOpen(item)}
        >
          <BookOpen className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">{item.isPremium && locked ? "Locked" : "Read"}</span>
        </Button>
        <Link
          to={`/tutor?subject=${encodeURIComponent(item.subjectSlug)}&contentId=${item._id}`}
          title={`Ask the tutor about ${item.title}`}
          aria-label={`Ask the tutor about ${item.title}`}
          className="interactive-press flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:border-amber-400/40 hover:text-amber-300 sm:size-8"
        >
          <MessageSquare className="size-3.5" aria-hidden />
        </Link>
        <button
          type="button"
          onClick={() => onQuiz(item)}
          title={`Quick check on ${item.subjectName}`}
          aria-label={`Quick check on ${item.subjectName}`}
          className="interactive-press flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:border-amber-400/40 hover:text-amber-300 sm:size-8"
        >
          <HelpCircle className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

export const BookTile = memo(BookTileBase);
