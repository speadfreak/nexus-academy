// ═══════════════════════════════════════════════════════════════════════
// LibraryBrowser — /library (Wave 1 rebuild)
//
// The browsing half of the old Dashboard page ("The Library"), rebuilt as
// its own screen: editorial header with live counts, search, content-type
// tabs, subject rail with counts, grade/exam-year filters, saved-first
// gallery with progressive reveal, honest locked/premium states.
//
// Backend contract (identical to the old page — see
// docs/REBUILD_INVENTORY.md §2):
//   subjects.getAll · content.getContent · content.getLibraryStats
//   bookmarks.getMyBookmarkIds · bookmarks.toggleBookmark
//   subscriptions.getEntitlements · profile.updateProfile (grade banner)
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useAppBootstrap } from "@/components/AppBootstrap";
import { useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookmarkCheck,
  CalendarDays,
  ClipboardList,
  GraduationCap,
  Presentation,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  X,
  XCircle,
  BookOpen,
  Library,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { PremiumPrompt } from "@/components/PremiumPrompt";
import { QuizFlow } from "@/components/QuizFlow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChipToggle, EmptyState, PageHeader, SkeletonLine } from "@/components/ds/app";
import { CONTENT_TYPES, type ContentType } from "@/convex/constants";
import type { ContentItemWithSubject } from "@/convex/content";
import { useFriendlyError } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { BookTile } from "./BookTile";

/* Progressive gallery batch — same constant as the old page. */
const REVEAL_BATCH = 24;

function RevealSentinel({ onReveal }: { onReveal: () => void }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onReveal();
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [onReveal]);
  return <div ref={ref} className="h-px w-full" aria-hidden />;
}

function BookSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="glass-panel aspect-[3/4] w-full animate-pulse rounded-2xl" />
      <SkeletonLine className="h-8 w-full" />
    </div>
  );
}

export default function LibraryBrowser() {
  const { t } = useTranslation("dashboard");
  const friendlyError = useFriendlyError();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState("");
  const [grade, setGrade] = useState("");
  const [subjectSlug, setSubjectSlug] = useState("");
  const [contentType, setContentType] = useState("");
  const [examYear, setExamYear] = useState("");
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [quizSubjectId, setQuizSubjectId] = useState<string>("");
  const [quizOpen, setQuizOpen] = useState(false);
  const [premiumPrompt, setPremiumPrompt] = useState<{ reason: "premium_content"; open: boolean } | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const { profile } = useAppBootstrap();
  const subjects = useQuery(api.subjects.getAll);
  const bookmarkIds = useQuery(api.bookmarks.getMyBookmarkIds);
  const toggleBookmark = useMutation(api.bookmarks.toggleBookmark);
  const entitlements = useQuery(api.subscriptions.getEntitlements);
  const content = useQuery(api.content.getContent, {
    grade: grade ? Number(grade) : undefined,
    subjectSlug: subjectSlug || undefined,
    contentType: (contentType || undefined) as ContentType | undefined,
    examYear: examYear ? Number(examYear) : undefined,
    searchQuery: searchQuery.trim() || undefined,
    prioritizeSaved: true,
  });
  const libraryStats = useQuery(api.content.getLibraryStats);

  /* "/" focuses search (kept from the old page) */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* Smart default grade — one-shot, same academic logic as the old page:
     grades 9–11 filter to their grade; grade 12 sees the cumulative 9–12
     archive because the EHEEE/ESSLCE covers the full curriculum. */
  const appliedDefaultRef = useRef(false);
  useEffect(() => {
    if (appliedDefaultRef.current) return;
    if (profile === undefined) return;
    appliedDefaultRef.current = true;
    if (!profile) return;
    if (profile.gradeLevel === null || profile.gradeLevel === undefined) return;
    if (profile.gradeLevel === 12) return;
    setGrade(String(profile.gradeLevel));
  }, [profile]);

  const hasFilters =
    searchQuery.trim() !== "" || grade !== "" || subjectSlug !== "" || contentType !== "" || examYear !== "" || bookmarkedOnly;

  const resetFilters = () => {
    setSearchQuery("");
    setGrade("");
    setSubjectSlug("");
    setContentType("");
    setExamYear("");
    setBookmarkedOnly(false);
  };

  const visibleContent = useMemo(() => {
    if (!content) return content;
    if (!bookmarkedOnly) return content;
    return content
      .filter((item) => bookmarkIds?.includes(item._id))
      .sort((a, b) => (b.bookmarkedAt ?? 0) - (a.bookmarkedAt ?? 0));
  }, [content, bookmarkedOnly, bookmarkIds]);

  const savedTiles = useMemo(() => (visibleContent ?? []).filter((item) => item.bookmarked), [visibleContent]);
  const restTiles = useMemo(() => (visibleContent ?? []).filter((item) => !item.bookmarked), [visibleContent]);

  const [revealedCount, setRevealedCount] = useState(REVEAL_BATCH);
  useEffect(() => {
    setRevealedCount(REVEAL_BATCH);
  }, [grade, subjectSlug, contentType, examYear, searchQuery, bookmarkedOnly]);
  const revealMore = useCallback(() => {
    setRevealedCount((c) => c + REVEAL_BATCH);
  }, []);

  /* Real counts from libraryStats (full catalog), falling back to the
     capped list while loading. */
  const typeCounts = useMemo(() => {
    const byType = libraryStats?.byContentType;
    return {
      all: libraryStats?.total ?? content?.length ?? 0,
      textbook: byType?.["textbook"] ?? 0,
      past_exam: byType?.["past_exam"] ?? 0,
      worksheet: byType?.["worksheet"] ?? 0,
      guides: (byType?.["student_guide"] ?? 0) + (byType?.["teacher_guide"] ?? 0),
    };
  }, [libraryStats, content]);

  const yearOptions = useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: current - 2002 }, (_, i) => current - i);
  }, []);

  const handleOpen = useCallback(
    (item: ContentItemWithSubject) => {
      if (item.isPremium && entitlements && !entitlements.premiumAccess) {
        setPremiumPrompt({ reason: "premium_content", open: true });
        return;
      }
      navigate(`/read/${item._id}`);
    },
    [entitlements, navigate],
  );

  const handleQuiz = useCallback((clicked: ContentItemWithSubject) => {
    setQuizSubjectId(clicked.subjectId);
    setQuizOpen(true);
  }, []);

  const handleToggleBookmark = useCallback(
    (item: ContentItemWithSubject) => {
      void toggleBookmark({ contentId: item._id })
        .then(() => {})
        .catch(() => toast.error(t("library.toastBookmarkError", { defaultValue: "Could not update your reading list." })));
    },
    [toggleBookmark, t],
  );

  /* Surprise me — prefers free items so the delight never bounces off the
     paywall. Same honest behavior as the old page. */
  const handleSurpriseMe = () => {
    if (!content || content.length === 0) {
      toast.info(t("library.toastEmpty", { defaultValue: "The library is being stocked — check back soon." }));
      return;
    }
    const freeItems = content.filter((item) => !item.isPremium);
    const pool = freeItems.length > 0 ? freeItems : content;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) {
      toast.success(t("library.toastSurprise", { defaultValue: "Picked a random resource for you — enjoy!" }));
      handleOpen(pick);
    }
  };

  const subjectCount = (slug: string) =>
    libraryStats?.bySubject.find((s) => s.slug === slug)?.count ?? 0;

  const typeTabs: { key: string; label: string; icon: typeof BookOpen; value: string; count: number }[] = [
    { key: "all", label: t("library.tabAll", { defaultValue: "All" }), icon: Library, value: "", count: typeCounts.all },
    { key: "textbook", label: t("library.tabTextbooks", { defaultValue: "Textbooks" }), icon: BookOpen, value: "textbook", count: typeCounts.textbook },
    { key: "past_exam", label: t("library.tabPastExams", { defaultValue: "Past exams" }), icon: CalendarDays, value: "past_exam", count: typeCounts.past_exam },
    { key: "worksheet", label: t("library.tabWorksheets", { defaultValue: "Worksheets" }), icon: ClipboardList, value: "worksheet", count: typeCounts.worksheet },
    { key: "guides", label: t("library.tabGuides", { defaultValue: "Guides" }), icon: Presentation, value: "guides", count: typeCounts.guides },
  ];

  return (
    <DashboardShell>
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 sm:gap-7">
        <PageHeader
          eyebrow={t("library.eyebrow", { defaultValue: "Grade 9–12 · EHEEE/ESSLCE" })}
          eyebrowIcon={Library}
          title={t("library.title", { defaultValue: "The Library" })}
          lede={
            <>
              {t("library.lede", {
                defaultValue: "Textbooks, past exams, worksheets and guides — the national learning shelf.",
              })}{" "}
              {libraryStats ? (
                <span className="font-semibold text-foreground/75">
                  {libraryStats.total} {t("library.resourcesCount", { defaultValue: "resources" })}.
                </span>
              ) : null}
            </>
          }
          actions={
            <>
              <ChipToggle
                active={bookmarkedOnly}
                onClick={() => setBookmarkedOnly((v) => !v)}
                ariaLabel={t("library.savedOnly", { defaultValue: "Saved only" })}
              >
                <BookmarkCheck className="mr-1 inline size-3.5" aria-hidden />
                {t("library.savedOnly", { defaultValue: "Saved only" })}
                {bookmarkIds?.length ? ` · ${bookmarkIds.length}` : ""}
              </ChipToggle>
              <button
                type="button"
                onClick={handleSurpriseMe}
                className="interactive-press inline-flex min-h-9 items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:border-amber-400/40 hover:text-amber-300"
              >
                <Shuffle className="size-3.5" aria-hidden />
                {t("library.surpriseMe", { defaultValue: "Surprise me" })}
              </button>
            </>
          }
        />

        {/* ── SEARCH ─────────────────────────────────────────────────── */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            id="library-search"
            ref={searchInputRef}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("library.searchPlaceholder", { defaultValue: "Search the national learning library…" })}
            aria-label={t("library.searchPlaceholder", { defaultValue: "Search the national learning library…" })}
            className="h-12 rounded-2xl border-border bg-card pl-11 pr-12 text-sm shadow-sm focus-visible:ring-2 focus-visible:ring-amber-400/50"
          />
          <kbd className="pointer-events-none absolute right-4 top-1/2 hidden -translate-y-1/2 rounded-md border border-border bg-muted px-2 py-1 font-mono text-[10px] text-muted-foreground sm:inline">
            /
          </kbd>
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label={t("library.clearSearch", { defaultValue: "Clear search" })}
              className="absolute right-3 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:text-foreground sm:right-14"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>

        {/* ── CONTENT TYPE TABS ──────────────────────────────────────── */}
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {typeTabs.map((tab) => {
            const active = contentType === tab.value || (tab.key === "guides" && (contentType === "student_guide" || contentType === "teacher_guide"));
            return (
              <ChipToggle
                key={tab.key}
                active={active}
                count={tab.count}
                onClick={() => {
                  if (tab.key === "guides") {
                    setContentType(contentType === "student_guide" || contentType === "teacher_guide" ? "" : "student_guide");
                  } else {
                    setContentType(tab.value);
                  }
                }}
              >
                <tab.icon className="size-3.5" aria-hidden />
                {tab.label}
              </ChipToggle>
            );
          })}
        </div>

        {/* ── SUBJECT RAIL (real counts) ─────────────────────────────── */}
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ChipToggle active={subjectSlug === ""} onClick={() => setSubjectSlug("")}>
            {t("library.subjectAll", { defaultValue: "All subjects" })}
          </ChipToggle>
          {(subjects ?? []).map((subject) => (
            <ChipToggle
              key={subject._id}
              active={subjectSlug === subject.slug}
              count={subjectCount(subject.slug)}
              onClick={() => setSubjectSlug(subjectSlug === subject.slug ? "" : subject.slug)}
            >
              {subject.name}
            </ChipToggle>
          ))}
        </div>

        {/* ── FILTER ROW ─────────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal className="size-3.5 text-muted-foreground" aria-hidden />
          <Select value={grade} onValueChange={setGrade}>
            <SelectTrigger className="h-9 w-[9.5rem] rounded-xl border-border bg-card text-xs" aria-label={t("library.gradeFilter", { defaultValue: "Grade" })}>
              <SelectValue placeholder={t("library.gradeFilter", { defaultValue: "Grade" })} />
            </SelectTrigger>
            <SelectContent>
              {["", "9", "10", "11", "12"].map((g) => (
                <SelectItem key={g || "any"} value={g}>
                  {g ? `${t("library.gradeN", { defaultValue: "Grade" })} ${g}` : t("library.gradeAny", { defaultValue: "Any grade" })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={examYear} onValueChange={setExamYear}>
            <SelectTrigger className="h-9 w-[10rem] rounded-xl border-border bg-card text-xs" aria-label={t("library.yearFilter", { defaultValue: "Exam year" })}>
              <SelectValue placeholder={t("library.yearFilter", { defaultValue: "Exam year" })} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">{t("library.yearAny", { defaultValue: "Any year" })}</SelectItem>
              {yearOptions.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <AnimatePresence>
            {hasFilters ? (
              <motion.button
                type="button"
                onClick={resetFilters}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                className="interactive-press inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-rose-400/30 bg-rose-400/10 px-3.5 py-1.5 text-xs font-semibold text-rose-300"
              >
                <XCircle className="size-3.5" aria-hidden />
                {t("library.clearFilters", { defaultValue: "Clear filters" })}
              </motion.button>
            ) : null}
          </AnimatePresence>
          <span className="type-caption ml-auto text-muted-foreground">
            {content === undefined
              ? t("library.counting", { defaultValue: "Counting…" })
              : `${visibleContent?.length ?? 0} ${t("library.shown", { defaultValue: "shown" })}`}
          </span>
        </div>

        {/* ── GALLERY — saved first, then the shelf ──────────────────── */}
        {content === undefined ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <BookSkeleton key={i} />
            ))}
          </div>
        ) : (visibleContent ?? []).length === 0 ? (
          <div className="glass-panel rounded-2xl">
            <EmptyState
              icon={hasFilters ? Search : BookOpen}
              title={hasFilters ? t("library.emptyFilteredTitle", { defaultValue: "Nothing matches those filters" }) : t("library.emptyTitle", { defaultValue: "The shelf is being stocked" })}
              body={
                hasFilters
                  ? t("library.emptyFilteredBody", { defaultValue: "Try a different grade, subject or search term — the archive is deeper than it looks." })
                  : t("library.emptyBody", { defaultValue: "New textbooks and past exams are added regularly. Check back soon." })
              }
              action={
                hasFilters ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="interactive-press inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-semibold hover:border-amber-400/40"
                  >
                    <XCircle className="size-4" aria-hidden />
                    {t("library.clearFilters", { defaultValue: "Clear filters" })}
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="flex flex-col gap-7">
            {savedTiles.length > 0 ? (
              <section aria-label={t("library.savedSection", { defaultValue: "Saved for you" })}>
                <h2 className="type-caption mb-3 flex items-center gap-2 font-bold uppercase tracking-[0.16em] text-amber-300/80">
                  <BookmarkCheck className="size-3.5" aria-hidden />
                  {t("library.savedSection", { defaultValue: "Saved for you" })}
                </h2>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {savedTiles.map((item) => (
                    <motion.div
                      key={item._id}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <BookTile
                        item={item}
                        locked={Boolean(item.isPremium && entitlements && !entitlements.premiumAccess)}
                        bookmarked={Boolean(item.bookmarked)}
                        onToggleBookmark={handleToggleBookmark}
                        onOpen={handleOpen}
                        onQuiz={handleQuiz}
                      />
                    </motion.div>
                  ))}
                </div>
              </section>
            ) : null}

            {restTiles.length > 0 ? (
              <section aria-label={t("library.browseSection", { defaultValue: "Browse the collection" })}>
                {savedTiles.length > 0 ? (
                  <h2 className="type-caption mb-3 flex items-center gap-2 font-bold uppercase tracking-[0.16em] text-muted-foreground">
                    <BookOpen className="size-3.5" aria-hidden />
                    {t("library.browseSection", { defaultValue: "Browse the collection" })}
                  </h2>
                ) : null}
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {restTiles.slice(0, revealedCount).map((item) => (
                    <motion.div
                      key={item._id}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <BookTile
                        item={item}
                        locked={Boolean(item.isPremium && entitlements && !entitlements.premiumAccess)}
                        bookmarked={Boolean(item.bookmarked)}
                        onToggleBookmark={handleToggleBookmark}
                        onOpen={handleOpen}
                        onQuiz={handleQuiz}
                      />
                    </motion.div>
                  ))}
                </div>
                {restTiles.length > revealedCount ? (
                  <RevealSentinel onReveal={revealMore} />
                ) : null}
              </section>
            ) : null}
          </div>
        )}

        {/* ── MODALS (same components as the old page) ───────────────── */}
        <QuizFlow
          open={quizOpen}
          onOpenChange={setQuizOpen}
          initialSubjectId={quizSubjectId || undefined}
          title={t("library.quickCheck", { defaultValue: "Quick check" })}
        />
        <PremiumPrompt
          open={premiumPrompt?.open ?? false}
          onOpenChange={(open) => setPremiumPrompt(open ? { reason: "premium_content", open } : null)}
          reason="premium_content"
        />
      </div>
    </DashboardShell>
  );
}
