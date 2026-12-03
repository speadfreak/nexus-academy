// ═══════════════════════════════════════════════════════════════════════
// DigitalExamPlayer — /exam-prep/digital/:contentId?mode=practice|exam
// (Wave 3a rebuild of pages/DigitalExam.tsx)
//
// NEW MERIDIAN CHROME around the SAME engine. The exam engine itself
// (timer, question navigator, review/submit screens, scoring, read-aloud,
// attempt persistence) is the proven component in
// components/exam/DigitalExamPlayer — imported UNCHANGED below and mounted
// exactly as the old page did (same props, same key). This wrapper only
// redesigns the honest waypoints around it.
//
// BACKEND CONTRACT — identical to the old page (no new/renamed Convex fns):
//   examPrepDigital.getDigitalPaper     (query, { contentId }) — reactive:
//                                       flips to ready → auto-lands in player
//   content.getReaderContent            (query, { contentId }) — paper row
//   contentAdmin.getDownloadUrl         (action, { contentId }) — premium
//                                       PDF gate; throwing = premium wall
//   examPrepDigital.requestDigitization (mutation, { contentId }) — student
//                                       kick so a not-ready paper converts NOW
//   ScanOcrRunner                       (mounted for scanned papers mid-OCR)
//
// STATE TRANSITIONS — kept exactly:
//   no contentId            → not found
//   queries loading         → loading shell
//   content missing         → not found
//   getDownloadUrl throws   → premium wall
//   digital row absent      → preparing (the kick above is on its way)
//   ready + verified + Qs   → ENGINE (the normal path — instant)
//   parked (needs_review /  → honest pointer to the original PDF
//   pdf_only)                 ("This is the answer-key document" when the
//                             row's error is ANSWER_KEY_DOCUMENT)
//   processing + scan       → live OCR progress + this tab helps read it
//   failed                  → calm waypoint, queue self-heals (retry kick)
//   anything else           → preparing
//
// Honesty rules preserved: the parser transcribes structure — it never
// invents questions, options, or answers; answers come only from the
// paper's own answer key. No trust badges are shown to students.
// ═══════════════════════════════════════════════════════════════════════

import { useAction, useMutation, useQuery } from "convex/react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Crown,
  FileWarning,
  Loader2,
  ScanLine,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";
import { useTranslation } from "react-i18next";
import {
  DigitalExamPlayer as ExamEngine,
  type DigitalQuestion,
  type ExamMode,
} from "@/components/exam/DigitalExamPlayer";
import { ScanOcrRunner } from "@/components/exam/ScanOcrRunner";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { Eyebrow, Reveal } from "@/components/ds";
import { ProgressBar } from "@/components/ds/app";

export default function DigitalExamPlayer() {
  const params = useParams<{ contentId: string }>();
  // In the real app the route is /exam-prep/digital/:contentId and useParams
  // carries the id. The rebuild harness mounts every page on a splat route
  // where named params don't exist, so fall back to the pathname — the
  // resolved value is identical in both worlds.
  const location = useLocation();
  const contentId =
    params.contentId ??
    location.pathname.match(/\/exam-prep\/digital\/([^/?]+)/)?.[1];
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useTranslation("dashboard");

  const modeParam = searchParams.get("mode") === "exam" ? "exam" : "practice";
  const [mode] = useState<ExamMode>(modeParam);

  const getDownloadUrl = useAction(api.contentAdmin.getDownloadUrl);
  const requestDigitization = useMutation(api.examPrepDigital.requestDigitization);

  // The paper row — reactive: flips to ready the moment conversion
  // completes, which auto-lands the student in the player.
  const digital = useQuery(
    api.examPrepDigital.getDigitalPaper,
    contentId ? { contentId: contentId as never } : "skip",
  );
  const content = useQuery(
    api.content.getReaderContent,
    contentId ? { contentId: contentId as never } : "skip",
  );

  const [premiumWall, setPremiumWall] = useState(false);
  // Resolved PDF url for the session — powers the player's original-page
  // viewer and the scan-OCR runner.
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);

  // ── Resolve the PDF URL (premium papers go through the server gate) ──
  const resolveUrl = useCallback(async (): Promise<string | null> => {
    if (pdfUrl) return pdfUrl;
    if (!content?.item || !contentId) return null;
    if (content.item.isPremium) {
      try {
        const { url } = await getDownloadUrl({ contentId: contentId as never });
        setPdfUrl(url);
        return url;
      } catch {
        setPremiumWall(true);
        return null;
      }
    }
    setPdfUrl(content.item.fileUrl);
    return content.item.fileUrl;
  }, [content, contentId, getDownloadUrl, pdfUrl]);

  // Papers that need the URL: ready players, and scans mid-OCR.
  const needsUrl =
    (digital?.status === "ready" ||
      (digital?.status === "processing" && digital.sourceMode === "scan")) &&
    !premiumWall;
  useEffect(() => {
    if (needsUrl && !pdfUrl) void resolveUrl();
  }, [needsUrl, pdfUrl, resolveUrl]);

  // ── STUDENT KICK: a paper that isn't ready yet asks the server engine
  // to convert it NOW, at student priority. Never renders a pipeline —
  // the reactive query does all the work.
  const autoKickRef = useRef(false);
  const kick = useCallback(async () => {
    if (!contentId) return;
    try {
      await requestDigitization({ contentId: contentId as never });
    } catch {
      // Premium wall / signed-out — the shells below already handle both.
    }
  }, [contentId, requestDigitization]);

  useEffect(() => {
    if (digital === null && content?.item && !autoKickRef.current && !premiumWall) {
      autoKickRef.current = true;
      void kick();
    }
  }, [digital, content, premiumWall, kick]);

  const playerQuestions = useMemo<DigitalQuestion[] | null>(() => {
    if (!digital || digital.status !== "ready" || !digital.questions) return null;
    return digital.questions as DigitalQuestion[];
  }, [digital]);

  // ── Render states ──
  if (!contentId) {
    return (
      <WaypointShell>
        <NotFoundWaypoint
          title={t("digitalExam.notFoundTitle", { defaultValue: "Paper not found" })}
          message={t("digitalExam.notSpecified", { defaultValue: "No paper specified." })}
        />
      </WaypointShell>
    );
  }
  if (content === undefined || digital === undefined) {
    return (
      <WaypointShell>
        <LoadingWaypoint label={t("digitalExam.loading", { defaultValue: "Loading the paper…" })} />
      </WaypointShell>
    );
  }
  if (content === null || !content.item) {
    return (
      <WaypointShell>
        <NotFoundWaypoint
          title={t("digitalExam.notFoundTitle", { defaultValue: "Paper not found" })}
          message={t("digitalExam.notFoundMessage", {
            defaultValue: "This paper doesn't exist (or was removed).",
          })}
        />
      </WaypointShell>
    );
  }

  const item = content.item;

  // Premium wall — the same gate the Reader enforces, shown honestly here.
  if (premiumWall) {
    return (
      <WaypointShell>
        <Reveal className="mx-auto max-w-xl glass-panel rounded-3xl border-premium/25 bg-premium/[0.05] p-8 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-premium/15 text-premium">
            <Crown className="size-6" aria-hidden />
          </span>
          <h2 className="mt-4 type-h2">{t("digitalExam.premiumTitle", { defaultValue: "This paper is premium" })}</h2>
          <p className="mt-2 type-body text-muted-foreground">
            {t("digitalExam.premiumBody", {
              defaultValue:
                "The digital version of {{title}} is part of Learnyx Premium — upgrade to unlock every past paper, fully digitized, with read-aloud and instant scoring.",
              title: item.title,
              interpolation: { escapeValue: false },
            })}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button onClick={() => navigate("/upgrade")} className="interactive-press gap-2">
              <Crown className="size-4" aria-hidden /> {t("digitalExam.seePlans", { defaultValue: "See plans" })}
            </Button>
            <Button
              variant="outline"
              onClick={() => navigate("/exam-prep?tab=papers")}
              className="interactive-press gap-2"
            >
              <ArrowLeft className="size-4" aria-hidden /> {t("digitalExam.backToPapers", { defaultValue: "Back to papers" })}
            </Button>
          </div>
        </Reveal>
      </WaypointShell>
    );
  }

  // Row not created yet (the kick above is on its way) → brief spinner.
  if (!digital) {
    return (
      <WaypointShell>
        <PreparingWaypoint item={item} contentId={contentId} />
      </WaypointShell>
    );
  }

  // ── Ready → the player itself (the normal path — instant) ──
  const playable =
    digital.status === "ready" &&
    digital.reviewStatus !== "needs_review" &&
    digital.reviewStatus !== "pdf_only";
  if (playable && playerQuestions && playerQuestions.length > 0) {
    return (
      <ExamEngine
        key={`${digital._id}-${mode}`}
        contentId={contentId}
        subjectId={item.subjectId}
        paperTitle={item.title}
        subjectName={item.subjectName}
        grade={item.grade}
        examYear={item.examYear ?? null}
        durationMinutes={item.durationMinutes ?? 120}
        mode={mode}
        questions={playerQuestions}
        pdfUrl={pdfUrl}
        pageCount={digital.pageCount ?? item.pageCount ?? null}
      />
    );
  }

  // ── Parked by the review pipeline (low confidence / answer-key doc) ──
  if (
    (digital.status === "ready" || digital.status === "failed") &&
    (digital.reviewStatus === "needs_review" || digital.reviewStatus === "pdf_only")
  ) {
    const isKeyDoc = (digital.error ?? "").includes("ANSWER_KEY_DOCUMENT");
    return (
      <WaypointShell>
        <Reveal className="mx-auto max-w-xl glass-panel rounded-3xl p-8 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <BookOpen className="size-6" aria-hidden />
          </span>
          <h2 className="mt-4 type-h2">
            {isKeyDoc
              ? t("digitalExam.keyDocTitle", { defaultValue: "This is the answer-key document" })
              : t("digitalExam.parkedTitle", { defaultValue: "Read this one from the original PDF" })}
          </h2>
          <p className="mt-2 type-body text-muted-foreground">
            {isKeyDoc
              ? t("digitalExam.keyDocBody", {
                  defaultValue:
                    "This PDF holds the answer key — pair it with the questions paper in Exam Prep. The original document opens below.",
                })
              : t("digitalExam.parkedBody", {
                  defaultValue:
                    "We haven't verified a digital version of this paper yet, so here's the original — exactly as it was printed.",
                })}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button variant="outline" asChild className="interactive-press gap-2">
              <Link to={`/read/${contentId}`}>
                <BookOpen className="size-4" aria-hidden /> {t("digitalExam.openOriginal", { defaultValue: "Open the original PDF" })}
              </Link>
            </Button>
            <Button variant="ghost" asChild className="interactive-press gap-2">
              <Link to="/exam-prep?tab=papers">
                <ArrowLeft className="size-4" aria-hidden /> {t("digitalExam.backToPapers", { defaultValue: "Back to papers" })}
              </Link>
            </Button>
          </div>
        </Reveal>
      </WaypointShell>
    );
  }

  // ── Scanned paper mid-OCR → honest live progress + this tab helps ──
  if (digital.status === "processing" && digital.sourceMode === "scan") {
    const done = digital.ocrDone ?? 0;
    const total = digital.ocrTotal ?? digital.pageCount ?? item.pageCount ?? 0;
    return (
      <WaypointShell>
        {pdfUrl && digital.ocrPagesPresent && total > 0 && (
          <ScanOcrRunner
            contentId={contentId}
            pdfUrl={pdfUrl}
            pageCount={total}
            ocrPagesPresent={digital.ocrPagesPresent}
            onError={(m) => setOcrError(m)}
          />
        )}
        <Reveal className="mx-auto max-w-md glass-panel rounded-3xl p-8 text-center">
          <ScanLine className="mx-auto size-7 animate-pulse text-amber-300" aria-hidden />
          <h2 className="mt-4 type-h2">{item.title}</h2>
          <p className="mt-1 type-caption text-muted-foreground">
            {item.subjectName} · {t("digitalExam.gradeN", { defaultValue: "Grade {{grade}}", grade: item.grade, interpolation: { escapeValue: false } })}
            {item.examYear !== undefined && item.examYear !== null ? ` · ${item.examYear}` : ""}
          </p>
          <p className="mt-3 type-body font-semibold text-foreground/90">
            {t("digitalExam.readingPage", {
              defaultValue: "Reading page {{page}} of {{total}}…",
              page: Math.min(done + 1, total),
              total,
              interpolation: { escapeValue: false },
            })}
          </p>
          <p className="mt-1 type-caption text-muted-foreground">
            {t("digitalExam.readingBody", {
              defaultValue:
                "This one is a scan — it's being read right now, and you'll jump in automatically. Every page is saved, so this only ever happens once.",
            })}
          </p>
          {total > 0 && (
            <ProgressBar
              value={(done / total) * 100}
              tone="gold"
              className="mx-auto mt-4 max-w-56"
            />
          )}
          {ocrError && (
            <p className="mt-3 type-caption text-rose-300/80">
              {ocrError}
              {t("digitalExam.ocrErrorNote", {
                defaultValue: " — the reading continues server-side; no need to do anything.",
              })}
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button variant="outline" asChild className="interactive-press gap-2">
              <Link to={`/read/${contentId}`}>
                <BookOpen className="size-4" aria-hidden /> {t("digitalExam.originalPdf", { defaultValue: "Original PDF" })}
              </Link>
            </Button>
            <Button variant="ghost" asChild className="interactive-press gap-2">
              <Link to="/exam-prep?tab=papers">
                <ArrowLeft className="size-4" aria-hidden /> {t("digitalExam.examPrep", { defaultValue: "Exam Prep" })}
              </Link>
            </Button>
          </div>
        </Reveal>
      </WaypointShell>
    );
  }

  // ── Failed (transient) → calm waypoint, the queue self-heals ──
  if (digital.status === "failed") {
    return (
      <WaypointShell>
        <Reveal className="mx-auto max-w-xl glass-panel rounded-3xl p-8 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <FileWarning className="size-6" aria-hidden />
          </span>
          <h2 className="mt-4 type-h2">{t("digitalExam.failedTitle", { defaultValue: "Finishing this paper up" })}</h2>
          <p className="mt-2 type-body text-muted-foreground">
            {t("digitalExam.failedBody", {
              defaultValue:
                "Our conversion engine hit a hiccup and is already re-preparing this paper. It usually takes just a few minutes — you'll jump in automatically the second it's ready.",
            })}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button onClick={() => void kick()} className="interactive-press gap-2">
              <Loader2 className="size-4" aria-hidden /> {t("digitalExam.tryAgain", { defaultValue: "Try again now" })}
            </Button>
            <Button variant="outline" asChild className="interactive-press gap-2">
              <Link to={`/read/${contentId}`}>
                <BookOpen className="size-4" aria-hidden /> {t("digitalExam.openOriginal", { defaultValue: "Open the original PDF" })}
              </Link>
            </Button>
            <Button variant="ghost" asChild className="interactive-press gap-2">
              <Link to="/exam-prep?tab=papers">
                <ArrowLeft className="size-4" aria-hidden /> {t("digitalExam.backToPapers", { defaultValue: "Back to papers" })}
              </Link>
            </Button>
          </div>
        </Reveal>
      </WaypointShell>
    );
  }

  // ── Not ready (text paper mid-parse — seconds) → brief spinner ──
  return (
    <WaypointShell>
      <PreparingWaypoint item={item} contentId={contentId} />
    </WaypointShell>
  );
}

// ─── Waypoint shells (MERIDIAN chrome) ──────────────────────────────────

function WaypointShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen bg-background">
      <main className="relative z-10 flex min-h-screen items-center justify-center px-3 py-6 sm:px-5 sm:py-10">
        <div className="flex w-full flex-col items-center">
          <Eyebrow icon={BookOpen} tone="gold" className="mb-5">
            Learnyx Academy ET · Exam Prep
          </Eyebrow>
          {children}
        </div>
      </main>
    </div>
  );
}

function PreparingWaypoint({
  item,
  contentId,
}: {
  item: { title: string; subjectName: string; grade: number; examYear?: number | null };
  contentId: string;
}) {
  const { t } = useTranslation("dashboard");
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto max-w-md glass-panel rounded-3xl p-8 text-center"
    >
      <Loader2 className="mx-auto size-7 animate-spin text-amber-300" aria-hidden />
      <h2 className="mt-4 type-h2">{item.title}</h2>
      <p className="mt-1 type-caption text-muted-foreground">
        {item.subjectName} · {t("digitalExam.gradeN", { defaultValue: "Grade {{grade}}", grade: item.grade, interpolation: { escapeValue: false } })}
        {item.examYear !== undefined && item.examYear !== null ? ` · ${item.examYear}` : ""}
      </p>
      <p className="mt-3 type-body font-semibold text-foreground/90">
        {t("digitalExam.preparingTitle", { defaultValue: "Preparing — you'll jump in automatically." })}
      </p>
      <p className="mt-1 type-caption text-muted-foreground">
        {t("digitalExam.preparingBody", {
          defaultValue: "The digital version is being finalized on our servers. No need to do anything.",
        })}
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button variant="outline" asChild className="interactive-press gap-2">
          <Link to={`/read/${contentId}`}>
            <BookOpen className="size-4" aria-hidden /> {t("digitalExam.originalPdf", { defaultValue: "Original PDF" })}
          </Link>
        </Button>
        <Button variant="ghost" asChild className="interactive-press gap-2">
          <Link to="/exam-prep?tab=papers">
            <ArrowLeft className="size-4" aria-hidden /> {t("digitalExam.examPrep", { defaultValue: "Exam Prep" })}
          </Link>
        </Button>
      </div>
    </motion.div>
  );
}

function LoadingWaypoint({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-24 text-muted-foreground" aria-busy="true">
      <Loader2 className="size-5 animate-spin" aria-hidden />
      <span className="type-body">{label}</span>
    </div>
  );
}

function NotFoundWaypoint({ title, message }: { title: string; message: string }) {
  const { t } = useTranslation("dashboard");
  return (
    <Reveal className="mx-auto max-w-md glass-panel rounded-3xl p-8 text-center">
      <FileWarning className="mx-auto size-8 text-muted-foreground/40" aria-hidden />
      <h2 className="mt-3 type-h2">{title}</h2>
      <p className="mt-1.5 type-caption text-muted-foreground">{message}</p>
      <Button variant="outline" asChild className="interactive-press mt-5 gap-2">
        <Link to="/exam-prep">
          <ArrowRight className="size-4" aria-hidden /> {t("digitalExam.goToExamPrep", { defaultValue: "Go to Exam Prep" })}
        </Link>
      </Button>
    </Reveal>
  );
}
