// ═══════════════════════════════════════════════════════════════════════
// TutorRoom — /tutor (Wave 2 rebuild) · THE STUDY ROOM, flagship screen.
//
// Rebuilt from src/pages/Tutor.tsx (4639 lines) as a cohesive file cluster
// under src/features/tutor/ with a NEW layout and the SAME backend
// contract. Nothing about the room's behavior is invented or dropped —
// every api.* ref, argument shape, storage key, toast and edge case below
// mirrors the old page (verified line-by-line during the rebuild).
//
//   QUERIES   subjects.getAll · ai.listConversations · ai.getMessages(skip)
//             ai.searchMessages(skip) · content.getContentItemMeta(skip)
//             content.getContent(skip) · subscriptions.getEntitlements
//             studySessions.getStreak · xp.getMyLevel
//             examPrep.getMyExamPrepResults · mockExam.getMyMockExams
//             useQuerySafe: aiRouter.getQueueRequest(skip)
//                           aiRouter.getMyPendingQueueRequest
//   ACTIONS   ai.sendMessage · ai.generateFollowUps · ai.regenerateReply
//             ai.branchConversation · ai.saveNotesFromConversation
//   MUTATIONS ai.truncateFromMessage · ai.deleteConversation
//             profile.updateProfile · studySessions.logSession
//
//   profile comes from useAppBootstrap() (the shell's single profile
//   subscription) instead of a second profile.getQuery — same backend
//   function, no duplicate subscription.
//
// LAYOUT — desktop: a two-pane workspace. Left: the conversation directory
// (glass rail, new-chat CTA, history search, bucketed conversation cards
// with subject chips + relative time, collapsible + persisted). Right: the
// chat pane (header with subject/context + actions, gold-underline mode
// tabs, session/exam bars, the message stream, the study composer, the
// collapsible study-tools drawer on xl). Mobile-first: the chat pane fills
// the viewport; the directory opens as an overlay drawer (44px targets,
// safe-area aware); the academic context opens as a bottom sheet. The room
// is immersive — it owns the viewport and the nav is reachable through the
// shell's `learnyx:open-nav` drawer channel (DashboardShell immersive
// contract preserved verbatim).
//
// RATE LIMIT / QUEUE — when every AI provider is busy, sendMessage queues
// the turn in Convex and returns { queued }. The room keeps the thinking
// indicator up, shows a live QueueCard (position + ETA via
// aiRouter.getQueueRequest), and releases the waiting state reactively
// when the retry worker's reply lands (or status becomes delivered/
// graceful). Abandoned turns flip the card to an honest failed state whose
// single action RESENDS the user's exact typed text. A refresh is survived
// via aiRouter.getMyPendingQueueRequest. On ordinary send failures the
// typed text AND attachments are restored to the composer — input is
// never lost, send again resends exactly what the student wrote.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useAppBootstrap } from "@/components/AppBootstrap";
import { useAction, useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Bot,
  ChevronDown,
  GraduationCap,
  Layers,
  Bookmark,
  MessageSquarePlus,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Search,
  Timer,
  Volume2,
  VolumeX,
  X,
  FileText,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { NotificationBell } from "@/components/NotificationBell";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { useMusic } from "@/components/music-player";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SkeletonLine } from "@/components/ds/app";
import { useFriendlyError, errorCode, errorMessage } from "@/lib/errors";
import {
  extractTutorFile,
  isImageFile,
  isLegacyOfficeFile,
  isSupportedDocFile,
  MAX_DOCS_PER_MESSAGE,
  type TutorFileExtraction,
} from "@/lib/tutorFiles";
import { PremiumPrompt } from "@/components/PremiumPrompt";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { useQuerySafe } from "@/hooks/useQuerySafe";
import { mathToSpeech, preloadMathRenderer } from "@/components/math";
import { cn } from "@/lib/utils";

import {
  CONCISE_STORAGE_KEY,
  GRADE_STORAGE_KEY,
  MODES,
  MODE_STORAGE_KEY,
  RAIL_STORAGE_KEY,
  SESSION_PHASES,
  SESSION_PHASE_STARTS,
  SESSION_TOTAL_MINUTES,
  STARTERS,
  GENERAL_STARTERS,
  TOOLS_STORAGE_KEY,
  VOICE_OUT_STORAGE_KEY,
  TutorMark,
  computeReadiness,
  fileToDownscaledDataUrl,
  isHarnessDefaultState,
  type ConversationRow,
  type MessageDoc,
  type SearchResult,
  type SessionState,
  type SubjectRow,
  type TutorMode,
} from "./tutorCore";
import { ConversationRail, StudyContextCard } from "./ConversationRail";
import {
  ActionChips,
  AssistantMessage,
  FollowUpsAndMiniCheck,
  QueueCard,
  ThinkingIndicator,
  UserMessage,
  modeLabelFor,
} from "./Messages";
import { WelcomeRoom, registerSubjectsResolver } from "./WelcomeRoom";
import { Composer, type ComposerEntitlements } from "./Composer";
import { AcademicContextSheet, SessionCompleteModal } from "./ContextSheets";

// ── localStorage-backed preferences (same keys as the old room) ─────────

function storedMode(): TutorMode {
  const stored = localStorage.getItem(MODE_STORAGE_KEY);
  return MODES.some((m) => m.id === stored) ? (stored as TutorMode) : "learn";
}
function storedGrade(): number | null {
  const stored = Number(localStorage.getItem(GRADE_STORAGE_KEY));
  return [9, 10, 11, 12].includes(stored) ? stored : null;
}

// ── The Study Room ──────────────────────────────────────────────────────

export default function TutorRoom() {
  const friendlyError = useFriendlyError();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation("tutor");
  const { profile } = useAppBootstrap();

  // ── Data (lifted to the top — single subscription per query) ──
  const subjects = useQuery(api.subjects.getAll);
  const conversations = useQuery(api.ai.listConversations);
  const entitlements = useQuery(api.subscriptions.getEntitlements);
  const streakData = useQuery(api.studySessions.getStreak);
  const levelData = useQuery(api.xp.getMyLevel);
  const prepResults = useQuery(api.examPrep.getMyExamPrepResults);
  const mockExamHistory = useQuery(api.mockExam.getMyMockExams);

  const updateProfile = useMutation(api.profile.updateProfile);
  const logSession = useMutation(api.studySessions.logSession);
  const saveNotes = useAction(api.ai.saveNotesFromConversation);

  // ── Study Room engine — edit / branch / regenerate / search / delete ──
  const truncateFrom = useMutation(api.ai.truncateFromMessage);
  const regenerateReply = useAction(api.ai.regenerateReply);
  const branchConversation = useAction(api.ai.branchConversation);
  const deleteConversationMutation = useMutation(api.ai.deleteConversation);

  // ── Core chat state ──
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [capPromptOpen, setCapPromptOpen] = useState(false);
  const [scopeSubjectId, setScopeSubjectId] = useState("");
  const [contentId, setContentId] = useState<string | null>(
    searchParams.get("contentId"),
  );
  const [input, setInput] = useState("");
  const [sending, setSending] = useState<{ content: string; edited?: boolean } | null>(null);
  const [isAwaiting, setIsAwaiting] = useState(false);

  // ── Message-level interaction state ──
  const [editing, setEditing] = useState<{ messageId: string; content: string; branch: boolean } | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [branching, setBranching] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // ── Sidebar state ──
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [armDeleteId, setArmDeleteId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // MOBILE 3.0 — the compact academic-context sheet (grade · stream ·
  // subject · textbook grounding) opened from the header context chip.
  const [contextOpen, setContextOpen] = useState(false);

  // ── Tools drawer (persisted) ──
  const [toolsOpen, setToolsOpen] = useState(
    () => localStorage.getItem(TOOLS_STORAGE_KEY) === "true",
  );
  const changeToolsOpen = (next: boolean) => {
    setToolsOpen(next);
    localStorage.setItem(TOOLS_STORAGE_KEY, String(next));
  };

  // ── DESKTOP WORKSPACE — collapsible conversation rail (persisted) ──
  // First visit has no stored preference: the rail opens on ≥1440 desks and
  // starts collapsed on the 1024–1439 laptop band (chat readability wins).
  // An explicit toggle is remembered and wins at every width ≥lg.
  const [railOpen, setRailOpen] = useState<boolean>(() => {
    const stored = localStorage.getItem(RAIL_STORAGE_KEY);
    if (stored === "true") return true;
    if (stored === "false") return false;
    return window.matchMedia("(min-width: 1440px)").matches;
  });
  const changeRailOpen = useCallback((next: boolean) => {
    setRailOpen(next);
    try {
      localStorage.setItem(RAIL_STORAGE_KEY, String(next));
    } catch {}
  }, []);

  // ── Tutor mode + academic memory (persisted client-side) ──
  const [mode, setMode] = useState<TutorMode>(storedMode);
  const [grade, setGrade] = useState<number | null>(storedGrade);
  const [stream, setStream] = useState<"natural" | "social">("natural");
  const [concise, setConcise] = useState(
    () => localStorage.getItem(CONCISE_STORAGE_KEY) === "true",
  );
  const profileSynced = useRef(false);
  useEffect(() => {
    if (!profile || profileSynced.current) return;
    profileSynced.current = true;
    if (profile.stream === "social") setStream("social");
    if (!grade && profile.gradeLevel) setGrade(profile.gradeLevel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  const changeGrade = (next: number | null) => {
    setGrade(next);
    if (next) localStorage.setItem(GRADE_STORAGE_KEY, String(next));
    else localStorage.removeItem(GRADE_STORAGE_KEY);
    if (next && next !== profile?.gradeLevel) {
      void updateProfile({ gradeLevel: next as 9 | 10 | 11 | 12 }).catch(() => {});
    }
  };

  const changeStream = (next: "natural" | "social") => {
    setStream(next);
    setScopeSubjectId("");
    if (next !== profile?.stream) {
      void updateProfile({ stream: next }).catch(() => {});
    }
  };

  const changeMode = (next: TutorMode) => {
    setMode(next);
    localStorage.setItem(MODE_STORAGE_KEY, next);
  };

  const changeConcise = (next: boolean) => {
    setConcise(next);
    localStorage.setItem(CONCISE_STORAGE_KEY, String(next));
  };

  // ── Voice output (TTS) ──
  const [voiceOut, setVoiceOut] = useState(
    () => localStorage.getItem(VOICE_OUT_STORAGE_KEY) === "true",
  );
  const voiceOutRef = useRef(voiceOut);
  useEffect(() => {
    voiceOutRef.current = voiceOut;
  }, [voiceOut]);
  // FLOWSTATE audio ducking — while the tutor's voice is speaking, dip the
  // study atmosphere so speech stays intelligible. Restored on end/cancel.
  const music = useMusic();
  const setDuckingRef = useRef(music.setDucking);
  useEffect(() => {
    setDuckingRef.current = music.setDucking;
  }, [music.setDucking]);
  const changeVoiceOut = (next: boolean) => {
    setVoiceOut(next);
    localStorage.setItem(VOICE_OUT_STORAGE_KEY, String(next));
    if (!next && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setDuckingRef.current(false);
    }
  };
  const speechLang = i18n.language?.startsWith("am") ? "am-ET" : "en-US";
  const speak = useCallback(
    (text: string) => {
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(mathToSpeech(text).slice(0, 1400));
      utterance.lang = speechLang;
      const voice = window.speechSynthesis
        .getVoices()
        .find((v) => v.lang?.toLowerCase().startsWith(speechLang.slice(0, 2)));
      if (voice) utterance.voice = voice;
      // FLOWSTATE: dip the study atmosphere under the tutor's voice.
      setDuckingRef.current(true);
      const restore = () => setDuckingRef.current(false);
      utterance.onend = restore;
      utterance.onerror = restore;
      window.speechSynthesis.speak(utterance);
    },
    [speechLang],
  );
  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      setDuckingRef.current(false);
    };
  }, []);

  // Warm the shared math renderer chunk (KaTeX + markdown) while the
  // student reads — first message typesets instantly, no lazy-chunk pop-in.
  useEffect(() => {
    const timer = window.setTimeout(() => preloadMathRenderer(), 1500);
    return () => window.clearTimeout(timer);
  }, []);

  // ── Voice input ──
  const speech = useSpeechRecognition({ lang: speechLang, continuous: false });
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (speech.transcript) {
      setInput((prev) => (prev ? prev + " " : "") + speech.transcript);
      speech.reset();
      inputRef.current?.focus();
    }
  }, [speech.transcript, speech.reset]);
  useEffect(() => {
    if (!speech.error) return;
    if (speech.error === "not-allowed" || speech.error === "service-not-allowed") {
      toast.error("Microphone access denied. Enable it in your browser settings to use voice input.");
    } else if (speech.error === "no-speech") {
      // Silent — the user just didn't say anything audible.
    } else {
      toast.error(`Voice input error: ${speech.error}`);
    }
  }, [speech.error]);

  // ── Attachments: images + study documents ──────────────────────────────
  const [images, setImages] = useState<string[]>([]);
  const [docs, setDocs] = useState<TutorFileExtraction[]>([]);
  const [attaching, setAttaching] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const handleAttach = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setAttaching(true);
    try {
      const picked = Array.from(files);
      const imageRoom = 3 - images.length;
      const docRoom = MAX_DOCS_PER_MESSAGE - docs.length;

      const nextImages: string[] = [];
      const nextDocs: TutorFileExtraction[] = [];
      let skipped = 0;

      for (const file of picked) {
        if (isImageFile(file)) {
          if (nextImages.length >= imageRoom) {
            skipped += 1;
            continue;
          }
          nextImages.push(await fileToDownscaledDataUrl(file));
        } else if (isSupportedDocFile(file)) {
          if (nextDocs.length >= docRoom) {
            skipped += 1;
            continue;
          }
          // Real text extraction — PDF via pdf.js, DOCX/PPTX/XLSX via the
          // OOXML zip, plain text directly. Throws with a user-facing
          // message when the file is unreadable.
          const extraction = await extractTutorFile(file);
          nextDocs.push(extraction);

          // ── Scanned-PDF vision fallback ──
          // A scanned textbook has no text layer. The extractor rendered
          // its first pages as JPEGs — attach them as images (respecting
          // the per-message image cap) so the tutor READS the page pixels
          // instead of failing with "no text".
          if (extraction.scanned && extraction.renderedPages?.length) {
            const imageRoomLeft = imageRoom - nextImages.length;
            const attachable = extraction.renderedPages.slice(
              0,
              Math.max(0, imageRoomLeft),
            );
            nextImages.push(...attachable.map((p) => p.dataUrl));
            if (attachable.length > 0) {
              toast.info(
                `"${file.name}" has no text layer (scanned PDF) — page ${attachable[0].pageNumber}${attachable.length > 1 ? `-${attachable[attachable.length - 1].pageNumber}` : ""} attached as image${attachable.length > 1 ? "s" : ""} so the tutor can read it visually.`,
              );
            } else {
              toast.error(
                `No image slots left for "${file.name}"'s scanned pages — send it in its own message so the tutor can see them.`,
              );
            }
          }
        } else if (isLegacyOfficeFile(file)) {
          toast.error(
            `"${file.name}" is a legacy Office file — save it as .docx/.pptx/.xlsx first.`,
          );
        } else {
          skipped += 1;
        }
      }

      if (nextImages.length > 0) {
        setImages((prev) => [...prev, ...nextImages].slice(0, 3));
      }
      if (nextDocs.length > 0) {
        setDocs((prev) => [...prev, ...nextDocs].slice(0, MAX_DOCS_PER_MESSAGE));
      }
      if (skipped > 0) {
        toast.error(
          `${skipped} file${skipped === 1 ? "" : "s"} skipped — max 3 images + ${MAX_DOCS_PER_MESSAGE} documents per message.`,
        );
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't read that file — try a text-based version.",
      );
    } finally {
      setAttaching(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // ── Follow-ups + mini-check ──
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [fetchingFollowUps, setFetchingFollowUps] = useState(false);
  const [miniCheck, setMiniCheck] = useState<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  } | null>(null);
  const [miniCheckAnswer, setMiniCheckAnswer] = useState<number | null>(null);

  const contentMeta = useQuery(
    api.content.getContentItemMeta,
    contentId ? { contentId: contentId as never } : "skip",
  );

  const sendMessage = useAction(api.ai.sendMessage);
  const generateFollowUps = useAction(api.ai.generateFollowUps);
  const messages = useQuery(
    api.ai.getMessages,
    selectedId ? { conversationId: selectedId as never } : "skip",
  );

  // ── Queue watching (rate-limit-proof routing) ──
  // When EVERY AI provider is busy, sendMessage queues the turn in Convex
  // and returns queued info instead of a reply. The UI keeps showing the
  // thinking indicator + the live QueueCard; when the scheduled retry
  // worker delivers the answer, it lands in `messages` via Convex
  // reactivity and the reply-landed effect clears the waiting state. The
  // pending query is also what restores a waiting state after a refresh.
  const [queuedTurn, setQueuedTurn] = useState<{
    requestId: string;
    conversationId: string;
    /** The exact typed text — kept so a failed turn can be resent verbatim. */
    content: string;
  } | null>(null);
  /** An abandoned queue row keeps the failed card (with resend) around. */
  const [queueFailed, setQueueFailed] = useState<{ conversationId: string; content: string } | null>(
    null,
  );
  // useQuerySafe: these two queries survive backend/frontend deploy windows —
  // if the Convex function is briefly missing, the page stays alive and the
  // queue UI just shows fallbacks.
  const queuedStatus = useQuerySafe(
    api.aiRouter.getQueueRequest,
    queuedTurn ? { requestId: queuedTurn.requestId as never } : "skip",
  );
  const myPendingTurn = useQuerySafe(api.aiRouter.getMyPendingQueueRequest);
  const awaitingSinceCountRef = useRef<number>(0);

  // ── Tutor history search (debounced) ──
  useEffect(() => {
    const id = setTimeout(() => setSearchQ(searchInput), 280);
    return () => clearTimeout(id);
  }, [searchInput]);
  const searchResults = useQuery(
    api.ai.searchMessages,
    searchOpen && searchQ.trim().length >= 2 ? { q: searchQ.trim() } : "skip",
  );

  useEffect(() => {
    if (!subjects) return;
    const slug = searchParams.get("subject");
    if (!slug) return;
    const match = subjects.find((s: { slug: string; _id: string }) => s.slug === slug);
    if (match) setScopeSubjectId(match._id as string);
  }, [subjects, searchParams]);

  // ── Derived: stream-filtered subjects ──
  const streamSubjects = useMemo(() => {
    if (!subjects) return [];
    return (subjects as SubjectRow[]).filter(
      (s) => s.stream === stream || s.stream === "common",
    );
  }, [subjects, stream]);

  const scopeSubject = useMemo(
    () => streamSubjects.find((s) => s._id === scopeSubjectId) ?? null,
    [streamSubjects, scopeSubjectId],
  );

  // ── Derived: readiness model from real results ──
  const readiness = useMemo(
    () =>
      computeReadiness(
        (prepResults ?? []) as {
          subjectName: string | null;
          scorePct: number | null;
          status: string;
          date: number;
        }[],
      ),
    [prepResults],
  );
  const weakest = useMemo(() => {
    if (readiness.per.size === 0) return null;
    let best: { name: string; readiness: number } | null = null;
    for (const [name, pct] of readiness.per) {
      if (!best || pct < best.readiness) best = { name, readiness: pct };
    }
    return best;
  }, [readiness]);
  const weakestSubjectRow = useMemo(() => {
    if (!weakest || !subjects) return null;
    return (
      (subjects as SubjectRow[]).find(
        (s) => s.name.toLowerCase() === weakest.name.toLowerCase(),
      ) ?? null
    );
  }, [weakest, subjects]);
  const quizCount = useMemo(
    () =>
      ((prepResults ?? []) as { kind: string }[]).filter((r) => r.kind === "quiz")
        .length,
    [prepResults],
  );
  const latestMock = useMemo(() => {
    if (!mockExamHistory) return null;
    const completed = mockExamHistory.filter(
      (h) => h.status === "completed" && h.totalScore !== undefined,
    );
    return completed.length > 0 ? completed[0] : null;
  }, [mockExamHistory]);

  // ── Textbooks scoped to the current subject (grounding) ──
  const textbooks = useQuery(
    api.content.getContent,
    scopeSubject ? { subjectSlug: scopeSubject.slug } : "skip",
  );
  const scopedTextbooks = useMemo(() => {
    if (!textbooks) return [];
    const gradeFiltered =
      grade && grade !== 12
        ? textbooks.filter((b: { grade: number }) => b.grade === grade)
        : textbooks;
    const rank = (tItem: { contentType: string }) =>
      tItem.contentType === "textbook" ? 0 : tItem.contentType === "past_exam" ? 1 : 2;
    return [...gradeFiltered]
      .sort((a: { contentType: string }, b: { contentType: string }) => rank(a) - rank(b))
      .slice(0, 4) as { _id: string; title: string; contentType: string; grade: number }[];
  }, [textbooks, grade]);

  // Register the resolver used by Recommended chips.
  useEffect(() => {
    registerSubjectsResolver(
      subjects
        ? (name: string) =>
            (subjects as SubjectRow[]).find(
              (s) => s.name.toLowerCase() === name.toLowerCase(),
            ) ?? null
        : null,
    );
    return () => registerSubjectsResolver(null);
  }, [subjects]);

  const starters = useMemo(() => {
    if (!scopeSubject) {
      return [
        ...GENERAL_STARTERS,
        ...STARTERS.natural.slice(0, 1),
        ...STARTERS.social.slice(0, 1),
      ].slice(0, 4);
    }
    return [
      ...GENERAL_STARTERS.slice(0, 1),
      ...(STARTERS[scopeSubject.stream] ?? []),
    ].slice(0, 4);
  }, [scopeSubject]);

  const startersWithMock = useMemo(() => {
    if (!latestMock) return starters;
    const mockPrompt = `I scored ${latestMock.totalScore}% on my last mock exam — what should I focus on to improve?`;
    return [mockPrompt, ...starters].slice(0, 4);
  }, [starters, latestMock]);

  // ── Canvas scroll model — the canvas scrolls, the page never does. ──
  const canvasRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const prevCountRef = useRef(0);
  const [newBelow, setNewBelow] = useState(false);

  const handleCanvasScroll = () => {
    const el = canvasRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distance < 80;
    atBottomRef.current = atBottom;
    setNewBelow((below) => (atBottom ? false : below));
  };

  const scrollToBottom = (smooth = true) => {
    const el = canvasRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    atBottomRef.current = true;
    setNewBelow(false);
  };

  useEffect(() => {
    const count = (messages?.length ?? 0) + (sending ? 1 : 0) + (isAwaiting || regenerating ? 1 : 0);
    const grew = count > prevCountRef.current;
    prevCountRef.current = count;
    if (!grew) return;
    if (atBottomRef.current) {
      const el = canvasRef.current;
      if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else {
      setNewBelow(true);
    }
  }, [messages, sending, isAwaiting, regenerating]);

  useEffect(() => {
    // An open conversation lands on its latest message instantly; the fresh
    // room (no conversation) stays at the TOP of the empty state so the
    // welcome is what a phone sees first.
    if (selectedId !== null) scrollToBottom(false);
    setEditing(null);
    setFollowUps([]);
    setMiniCheck(null);
    setMiniCheckAnswer(null);
  }, [selectedId]);

  // ── Exam-mode transformation — the coach timer ──
  const [examStartedAt, setExamStartedAt] = useState<number | null>(null);
  const [examTick, setExamTick] = useState(0);
  useEffect(() => {
    if (mode === "exam") {
      setExamStartedAt((prev) => prev ?? Date.now());
      const id = setInterval(() => setExamTick((v) => v + 1), 1000);
      return () => clearInterval(id);
    }
    setExamStartedAt(null);
    return undefined;
  }, [mode]);
  void examTick;
  const examElapsedSec = examStartedAt ? Math.floor((Date.now() - examStartedAt) / 1000) : 0;

  // ── Send pipeline ──
  const handleSend = async (
    raw?: string,
    opts?: {
      subjectId?: string;
      modeOverride?: TutorMode;
      imagesOverride?: string[];
      edited?: boolean;
    },
  ) => {
    const content = (raw ?? input).trim();
    if ((!content && images.length === 0 && docs.length === 0) || isAwaiting) return;
    setInput("");
    const sentImages = opts?.imagesOverride ?? images;
    const sentDocs = docs;
    const sentContent = content;
    setImages([]);
    setDocs([]);
    setSending({
      content:
        content ||
        (sentImages.length > 0
          ? "📸 Solve this and explain every step."
          : `📄 Studying ${sentDocs[0]?.name ?? "your file"}…`),
      edited: opts?.edited,
    });
    setIsAwaiting(true);
    setFollowUps([]);
    setMiniCheck(null);
    setMiniCheckAnswer(null);
    const effectiveMode = opts?.modeOverride ?? mode;
    let keepAwaiting = false;
    try {
      const result = await sendMessage({
        conversationId: (selectedId || undefined) as never,
        content,
        subjectId: ((opts?.subjectId ?? scopeSubjectId) || undefined) as never,
        contentId: (contentId || undefined) as never,
        mode: effectiveMode,
        grade: (grade ?? undefined) as 9 | 10 | 11 | 12 | undefined,
        images: sentImages.length > 0 ? sentImages : undefined,
        files:
          sentDocs.length > 0
            ? sentDocs.map((doc) => ({
                name: doc.name,
                mime: doc.mime,
                size: doc.size,
                chars: doc.chars,
                ...(doc.pages !== undefined ? { pages: doc.pages } : {}),
                text: doc.text,
              }))
            : undefined,
        concise,
      });
      if (!selectedId && result?.conversationId) setSelectedId(result.conversationId as string);

      // Queued path — every provider was busy. The turn is saved in Convex
      // and a scheduled retry worker answers it; keep the thinking indicator
      // + queue card up (with a live position) and let the reply-landed
      // effect below close the loop. NEVER an error toast. The exact typed
      // text is kept on the queued turn so it can always be resent.
      if (result && result.queued) {
        awaitingSinceCountRef.current = messages?.length ?? 0;
        setQueuedTurn({
          requestId: result.queued.requestId as string,
          conversationId: result.conversationId as string,
          content: sentContent,
        });
        keepAwaiting = true;
        return;
      }

      // The uploads are now part of the tutor's persistent memory — say so,
      // so "will it remember this?" is answered before it's asked.
      if (sentDocs.length > 0) {
        toast.success(
          sentDocs.length === 1
            ? `📄 "${sentDocs[0].name}" saved to your study memory.`
            : `📄 ${sentDocs.length} files saved to your study memory.`,
        );
      }

      // Voice output — read the reply aloud when the student enabled it.
      if (result && result.reply && voiceOutRef.current) speak(result.reply);

      if (session?.running) {
        setSession((s) => (s ? { ...s, userMessages: s.userMessages + 1 } : s));
      }

      // Follow-ups (fire-and-forget)
      setFetchingFollowUps(true);
      try {
        const fu = await generateFollowUps({
          conversationId: result.conversationId as never,
          subjectId: ((opts?.subjectId ?? scopeSubjectId) || undefined) as never,
        });
        setFollowUps(fu.followUps ?? []);
        setMiniCheck(fu.miniCheck ?? null);
      } catch {
        // Non-fatal
      } finally {
        setFetchingFollowUps(false);
      }
    } catch (error) {
      if (errorCode(error) === "daily_limit_reached") {
        setCapPromptOpen(true);
        setInput((cur) => (cur.trim() ? cur : sentContent));
        setImages((cur) => (cur.length ? cur : sentImages));
        setDocs((cur) => (cur.length ? cur : sentDocs));
      } else {
        toast.error(friendlyError(error, "The tutor couldn't reply. Try again."));
        // INPUT IS NEVER LOST — the exact typed text and attachments go
        // back into the composer (unless the student already typed/attached
        // something newer), so a plain "send" resends precisely what they
        // wrote the first time.
        setInput((cur) => (cur.trim() ? cur : sentContent));
        setImages((cur) => (cur.length ? cur : sentImages));
        setDocs((cur) => (cur.length ? cur : sentDocs));
        toast.info(t("tutor:inputRestored", {
          defaultValue: "Your message is back in the composer — press send to retry.",
        }));
      }
    } finally {
      setSending(null);
      // A queued turn keeps the thinking indicator alive until the retry
      // worker delivers the reply (see the reply-landed effect).
      if (!keepAwaiting) setIsAwaiting(false);
    }
  };

  // Keep a ref so the session timer can trigger sends without stale closures.
  const sendRef = useRef(handleSend);
  useEffect(() => {
    sendRef.current = handleSend;
  });

  // ── Reply-landed effect — closes out a queued turn when the answer
  // arrives. The retry worker inserts the assistant reply into the
  // conversation; the messages query updates reactively and this effect
  // releases the waiting UI (and fires the follow-up chips for the
  // delivered answer). Survives refreshes because the queue row lives in
  // Convex, not in component state.
  useEffect(() => {
    if (!queuedTurn || !messages) return;
    const last = messages[messages.length - 1];
    const workerClosed =
      queuedStatus?.status === "delivered" || queuedStatus?.status === "graceful";
    const replyLanded =
      workerClosed ||
      (messages.length > awaitingSinceCountRef.current && last?.role === "assistant");
    if (!replyLanded) return;
    const convId = queuedTurn.conversationId;
    setQueuedTurn(null);
    setIsAwaiting(false);
    // Follow-ups for the delivered answer — only when the student is still
    // looking at that conversation (fire-and-forget, never an error).
    if (selectedId === convId) {
      void (async () => {
        setFetchingFollowUps(true);
        try {
          const fu = await generateFollowUps({
            conversationId: convId as never,
          });
          setFollowUps(fu.followUps ?? []);
          setMiniCheck(fu.miniCheck ?? null);
        } catch {
          // Non-fatal
        } finally {
          setFetchingFollowUps(false);
        }
      })();
    }
  }, [queuedTurn, queuedStatus, messages, selectedId, generateFollowUps]);

  // Abandoned queue row — the worker gave up for good; stop waiting and say
  // so honestly. The failed QueueCard keeps the exact text and offers ONE
  // action: resend my message. (This basically never happens: providers
  // only have to recover for one attempt in ~40s, then graceful mode keeps
  // the answer flowing — but the UI must never hang forever.)
  useEffect(() => {
    if (queuedStatus?.status === "abandoned" && queuedTurn) {
      setQueueFailed({
        conversationId: queuedTurn.conversationId,
        content: queuedTurn.content,
      });
      setQueuedTurn(null);
      setIsAwaiting(false);
      toast.error(
        "The tutor stayed too busy to answer that one — please send it again.",
      );
    }
  }, [queuedStatus, queuedTurn]);

  const resendFailedTurn = useCallback(() => {
    if (!queueFailed) return;
    const content = queueFailed.content;
    setQueueFailed(null);
    if (content.trim()) void handleSend(content);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queueFailed]);

  // ── Refresh survival — restore the waiting UI if the student refreshed
  // (or navigated back) while a queued turn is still pending in Convex.
  useEffect(() => {
    if (!myPendingTurn || queuedTurn || isAwaiting) return;
    // Harness safety: the "empty" fixture state returns [] for this query —
    // a real pending row always carries _id + conversationId.
    if (!("_id" in myPendingTurn) || !myPendingTurn.conversationId) return;
    if (selectedId && myPendingTurn.conversationId !== selectedId) return;
    awaitingSinceCountRef.current = messages?.length ?? 0;
    setQueuedTurn({
      requestId: myPendingTurn._id as string,
      conversationId: myPendingTurn.conversationId as string,
      content: "",
    });
    setIsAwaiting(true);
  }, [myPendingTurn, queuedTurn, isAwaiting, selectedId, messages]);

  // ── Message actions — copy, edit & resend, branch, retry, trim ──

  const handleCopy = useCallback(async (message: MessageDoc) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message._id);
      setTimeout(() => setCopiedId((c) => (c === message._id ? null : c)), 1600);
    } catch {
      toast.error("Couldn't copy — select the text manually.");
    }
  }, []);

  // All message-level handlers are useCallback-wrapped: AssistantMessage
  // and UserMessage are React.memo components, and stable identities here
  // are what let one copying/editing/hovering message re-render alone
  // instead of re-parsing markdown for the entire conversation.
  const handleRegenerate = useCallback(async () => {
    if (!selectedId || regenerating || isAwaiting) return;
    setRegenerating(true);
    try {
      const regen = await regenerateReply({
        conversationId: selectedId as never,
        mode,
        grade: (grade ?? undefined) as 9 | 10 | 11 | 12 | undefined,
        concise,
      });
      if (regen.queued) {
        // Every provider busy — the answer arrives automatically via the
        // Convex queue worker (survives refresh). isAwaiting hands the
        // waiting state to the queue watcher (reply-landed effect).
        awaitingSinceCountRef.current = messages?.length ?? 0;
        setQueuedTurn({
          requestId: regen.queued.requestId as string,
          conversationId: selectedId as string,
          content: "",
        });
        setIsAwaiting(true);
      }
    } catch (error) {
      if (errorCode(error) === "daily_limit_reached") setCapPromptOpen(true);
      else toast.error(friendlyError(error, "Couldn't regenerate the answer."));
    } finally {
      setRegenerating(false);
    }
  }, [selectedId, regenerating, isAwaiting, regenerateReply, mode, grade, concise, friendlyError, messages]);

  const saveEdit = useCallback(async (message: MessageDoc, content: string) => {
    if (!selectedId || !content.trim() || isAwaiting) return;
    setEditing(null);
    try {
      await truncateFrom({
        conversationId: selectedId as never,
        messageId: message._id as never,
      });
      await sendRef.current(content, {
        imagesOverride: message.images ?? [],
        edited: true,
      });
    } catch (error) {
      toast.error(friendlyError(error, "Couldn't resend that message."));
    }
  }, [selectedId, isAwaiting, truncateFrom, friendlyError]);

  const branchEdit = useCallback(async (message: MessageDoc, content: string) => {
    if (!selectedId || !content.trim() || isAwaiting || branching) return;
    setEditing(null);
    setBranching(true);
    try {
      const result = await branchConversation({
        conversationId: selectedId as never,
        messageId: message._id as never,
        content,
        mode,
        grade: (grade ?? undefined) as 9 | 10 | 11 | 12 | undefined,
        concise,
      });
      setSelectedId(result.conversationId as string);
      if (result.queued) {
        // Every provider busy — the branch + edited message already exist;
        // the Convex queue worker answers it and the reply appears live.
        toast(
          "Branch created — the tutor is busy right now, your answer will appear here automatically.",
        );
      } else {
        toast.success("Branch created — the original conversation stays untouched.");
      }
    } catch (error) {
      if (errorCode(error) === "daily_limit_reached") setCapPromptOpen(true);
      else toast.error(friendlyError(error, "Couldn't create the branch."));
    } finally {
      setBranching(false);
    }
  }, [selectedId, isAwaiting, branching, branchConversation, mode, grade, concise, friendlyError]);

  const retryFrom = useCallback(async (message: MessageDoc) => {
    if (!selectedId || isAwaiting) return;
    try {
      await truncateFrom({
        conversationId: selectedId as never,
        messageId: message._id as never,
      });
      await sendRef.current(message.content, {
        imagesOverride: message.images ?? [],
      });
    } catch (error) {
      toast.error(friendlyError(error, "Couldn't retry from there."));
    }
  }, [selectedId, isAwaiting, truncateFrom, friendlyError]);

  const deleteFrom = useCallback(async (message: MessageDoc) => {
    if (!selectedId || isAwaiting) return;
    try {
      await truncateFrom({
        conversationId: selectedId as never,
        messageId: message._id as never,
      });
      toast("Thread trimmed — everything from that point is gone.");
    } catch (error) {
      toast.error(friendlyError(error, "Couldn't trim the thread."));
    }
  }, [selectedId, isAwaiting, truncateFrom, friendlyError]);

  // ── Stable message-list callbacks (memoized message props) ──
  const onEditStart = useCallback(
    (m: MessageDoc, branchFlag: boolean) =>
      setEditing({ messageId: m._id, content: m.content, branch: branchFlag }),
    [],
  );
  const onEditChange = useCallback(
    (content: string) => setEditing((cur) => (cur ? { ...cur, content } : cur)),
    [],
  );
  const onEditCancel = useCallback(() => setEditing(null), []);
  // sendRef always points at the latest handleSend, so this callback is
  // created once and keeps AssistantMessage's memo perfectly stable.
  const onContinue = useCallback(
    () =>
      void sendRef.current(
        "Continue from exactly where you stopped — same explanation, next part. Don't repeat what you already wrote.",
      ),
    [],
  );

  const handleNewChat = useCallback(() => {
    setSelectedId(null);
    setContentId(null);
    setSending(null);
    setIsAwaiting(false);
    setInput("");
    setImages([]);
    setDocs([]);
    setEditing(null);
    setFollowUps([]);
    setMiniCheck(null);
    setQueueFailed(null);
    setMobileNavOpen(false);
  }, []);

  const handleDeleteConversation = async (id: string) => {
    try {
      await deleteConversationMutation({ conversationId: id as never });
      if (selectedId === id) handleNewChat();
      toast.success("Conversation deleted.");
    } catch (error) {
      toast.error(friendlyError(error, "Couldn't delete the conversation."));
    }
  };

  const openConversation = useCallback(
    (id: string) => {
      setSelectedId(id);
      setSending(null);
      setContentId(null);
      setImages([]);
      setDocs([]);
      const match = conversations?.find((c) => c._id === (id as never));
      if (match?.subjectId) setScopeSubjectId(match.subjectId as string);
      setMobileNavOpen(false);
    },
    [conversations],
  );

  // DEV HARNESS ONLY — window.__REBUILD_STATE__ is undefined in production,
  // so this never fires outside the rebuild harness: there it auto-opens
  // the most recent conversation so screenshots exercise the real message
  // pipeline (math/table rendering, provenance, chips).
  const harnessAutoOpened = useRef(false);
  useEffect(() => {
    if (harnessAutoOpened.current || !isHarnessDefaultState()) return;
    if (!conversations?.length) return;
    harnessAutoOpened.current = true;
    setSelectedId(conversations[0]._id);
    if (conversations[0].subjectId) setScopeSubjectId(conversations[0].subjectId as string);
  }, [conversations]);

  // ── Guided Study Session ──
  const [session, setSession] = useState<SessionState>(null);
  const [sessionComplete, setSessionComplete] = useState<{
    xpAwarded: number;
    levelUp: boolean;
    userMessages: number;
    subjectName: string;
  } | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!session?.running) return;
    const id = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(id);
  }, [session?.running]);

  const completeSession = useCallback(
    async (state: NonNullable<SessionState>) => {
      const endedAt = Date.now();
      const duration = Math.max(
        1,
        Math.min(
          Math.floor((endedAt - state.startedAt) / 1000),
          SESSION_TOTAL_MINUTES * 60,
        ),
      );
      setSession((s) => (s ? { ...s, running: false } : s));
      try {
        const result = await logSession({
          subjectId: state.subjectId as never,
          durationSeconds: duration,
          startedAt: state.startedAt,
          endedAt,
          localDate: new Date().toLocaleDateString("en-CA"),
        });
        setSessionComplete({
          xpAwarded: result.xpAwarded,
          levelUp: result.levelUp,
          userMessages: state.userMessages,
          subjectName: state.subjectName,
        });
      } catch {
        toast.error("Session finished, but focus XP couldn't be logged.");
        setSessionComplete({
          xpAwarded: 0,
          levelUp: false,
          userMessages: state.userMessages,
          subjectName: state.subjectName,
        });
      }
    },
    [logSession],
  );

  const sessionElapsedSec = session?.running
    ? Math.floor((Date.now() - session.startedAt) / 1000)
    : 0;

  // Phase advance + completion — driven by the 1-second tick.
  useEffect(() => {
    if (!session?.running) return;
    const elapsedMin = Math.floor(sessionElapsedSec / 60);
    if (elapsedMin >= SESSION_TOTAL_MINUTES) {
      void completeSession(session);
      return;
    }
    let idx = 0;
    for (let i = SESSION_PHASES.length - 1; i >= 0; i--) {
      if (elapsedMin >= SESSION_PHASE_STARTS[i]) {
        idx = i;
        break;
      }
    }
    if (idx !== session.phaseIndex) {
      setSession((s) => (s ? { ...s, phaseIndex: idx } : s));
      const phase = SESSION_PHASES[idx];
      void sendRef.current?.(phase.prompt(session.subjectName), {
        subjectId: session.subjectId,
        modeOverride: idx === 2 ? "practice" : "learn",
      });
      toast(`⏱ Phase ${idx + 1}: ${phase.label}`, { duration: 3500 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, session?.running]);

  const startSession = (subject: SubjectRow) => {
    setSelectedId(null);
    setContentId(null);
    setSending(null);
    setInput("");
    setScopeSubjectId(subject._id);
    setMode("learn");
    localStorage.setItem(MODE_STORAGE_KEY, "learn");
    const fresh: NonNullable<SessionState> = {
      subjectId: subject._id,
      subjectName: subject.name,
      startedAt: Date.now(),
      phaseIndex: 0,
      running: true,
      userMessages: 0,
    };
    setSession(fresh);
    void sendRef.current?.(SESSION_PHASES[0].prompt(subject.name), {
      subjectId: subject._id,
      modeOverride: "learn",
    });
  };

  const activeConversation = conversations?.find(
    (c: { _id: string }) => c._id === (selectedId as never),
  );

  const discussing = activeConversation?.contentTitle ?? contentMeta?.title ?? null;

  // Honest textbook provenance — grounded chats show which document the
  // discussion is anchored to and link to the real file in the Reader.
  const groundSourceId =
    (contentId ?? (activeConversation?.contentId as string | undefined)) ?? null;
  const groundSource =
    groundSourceId && discussing
      ? { contentId: groundSourceId, title: discussing }
      : null;

  const lastAssistantId = useMemo(() => {
    if (!messages) return null;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant") return messages[i]._id as string;
    }
    return null;
  }, [messages]);

  const makeNotes = async () => {
    if (!selectedId) return;
    toast.loading("Turning the last answer into notes…", { id: "notes" });
    try {
      await saveNotes({ conversationId: selectedId as never });
      toast.success("Saved to your Notes 📝", {
        id: "notes",
        action: { label: "Open", onClick: () => navigate("/notes") },
      });
    } catch (error) {
      toast.error(errorMessage(error, "Couldn't save the note."), { id: "notes" });
    }
  };

  const groundTextbook = (book: { _id: string; title: string }) => {
    // Reset the thread FIRST (it clears contentId), then apply the grounding —
    // otherwise the reset wipes the freshly-picked textbook.
    handleNewChat();
    setContentId(book._id);
    toast.success(
      t("tutor:textbookGrounded", {
        defaultValue: "Answers will now be grounded in “{{title}}”",
        title: book.title,
      }),
    );
  };

  const busy = isAwaiting || branching;
  const modeLabel = modeLabelFor(mode);
  const sessionRemainingSec = session?.running
    ? Math.max(0, SESSION_TOTAL_MINUTES * 60 - sessionElapsedSec)
    : 0;
  const fmtCountdown = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

  const activeTextbookId = (contentId ?? (activeConversation?.contentId as string | undefined)) ?? null;

  // Queue card visibility — only for the conversation being viewed.
  const showQueueCard =
    queuedTurn !== null &&
    queuedTurn.conversationId === (selectedId ?? "") &&
    queuedStatus?.status !== "abandoned";
  const showQueueFailed = queueFailed?.conversationId === (selectedId ?? "");
  const queuePosition = queuedStatus?.position ?? 1;
  const queueEta = queuedStatus?.etaSeconds ?? 20;

  // ── Shared fragments ──

  const contextCard = (
    <StudyContextCard
      displayName={profile?.displayName ?? null}
      grade={grade}
      streamLabel={
        stream === "social"
          ? t("tutor:ctxSocial", { defaultValue: "Social Science" })
          : t("tutor:ctxNatural", { defaultValue: "Natural Science" })
      }
      weakestName={weakest?.name ?? null}
      readinessOverall={readiness.overall}
      concise={concise}
      onConciseChange={changeConcise}
    />
  );

  const railCollapseButton = (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="size-9 shrink-0 rounded-xl bg-foreground/5 interactive-press"
          onClick={() => changeRailOpen(false)}
          aria-label="Collapse conversations panel"
          title="Collapse — more room for the chat"
        >
          <PanelLeftClose className="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">Collapse — more room for the chat</TooltipContent>
    </Tooltip>
  );

  return (
    <DashboardShell immersive>
      <div className="flex h-full min-h-0">
        {/* ── Left rail — the conversation directory (desktop, collapsible) ──
            One motion.aside owns the geometry: the width springs between
            300px and 64px while the two layers cross-fade — no jump, no
            content squish, and the active conversation never resets. */}
        <motion.aside
          initial={false}
          animate={{ width: railOpen ? 300 : 64 }}
          transition={{ type: "spring", stiffness: 400, damping: 34, mass: 0.8 }}
          className="relative hidden shrink-0 overflow-hidden border-r border-border/60 lg:block"
          aria-label="Conversations and study context"
        >
          {/* Expanded layer */}
          <div
            className={cn(
              "absolute inset-y-0 left-0 flex min-h-0 w-[300px] flex-col gap-3 py-3 pr-4 pl-1 transition-opacity duration-200",
              railOpen ? "opacity-100" : "pointer-events-none opacity-0",
            )}
          >
            <ConversationRail
              conversations={conversations as ConversationRow[] | undefined}
              selectedId={selectedId}
              searchOpen={searchOpen}
              onToggleSearch={() => {
                setSearchOpen((o) => !o);
                setSearchInput("");
              }}
              searchInput={searchInput}
              onSearchInput={setSearchInput}
              searchResults={searchResults as SearchResult[] | undefined}
              searchLoading={searchResults === undefined && searchQ.trim().length >= 2}
              armDeleteId={armDeleteId}
              onArmDelete={(id) => {
                setArmDeleteId(id);
                setTimeout(
                  () => setArmDeleteId((cur) => (cur === id ? null : cur)),
                  2600,
                );
              }}
              onDelete={(id) => {
                setArmDeleteId(null);
                void handleDeleteConversation(id);
              }}
              onSelect={openConversation}
              onNewChat={handleNewChat}
              sendDisabled={isAwaiting}
              showContextCard
              contextCard={contextCard}
              headerExtra={railCollapseButton}
            />
          </div>

          {/* Collapsed rail — expand, new chat, search */}
          <div
            className={cn(
              "absolute inset-y-0 left-0 flex w-[64px] flex-col items-center gap-1.5 py-2 transition-opacity duration-200",
              railOpen ? "pointer-events-none opacity-0" : "opacity-100",
            )}
          >
            <Tooltip delayDuration={200}>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9 shrink-0 rounded-xl text-muted-foreground interactive-press hover:text-foreground"
                  onClick={() => changeRailOpen(true)}
                  aria-label="Expand conversations panel"
                >
                  <PanelLeftOpen className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={10}>Conversations</TooltipContent>
            </Tooltip>
            <Tooltip delayDuration={200}>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9 shrink-0 rounded-xl text-muted-foreground interactive-press hover:text-foreground"
                  onClick={handleNewChat}
                  disabled={isAwaiting}
                  aria-label="Start a new chat"
                >
                  <MessageSquarePlus className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={10}>New chat</TooltipContent>
            </Tooltip>
            <Tooltip delayDuration={200}>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "size-9 shrink-0 rounded-xl text-muted-foreground interactive-press hover:text-foreground",
                    searchOpen && "text-primary",
                  )}
                  onClick={() => {
                    changeRailOpen(true);
                    setSearchOpen(true);
                  }}
                  aria-label="Search your Tutor history"
                >
                  <Search className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={10}>Search history</TooltipContent>
            </Tooltip>
          </div>
        </motion.aside>

        {/* ── Workspace ── */}
        <section className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          {/* MOBILE APP HEADER — one calm row: ☰ conversations · identity +
              academic-context chip (opens the grade/stream/subject/textbook
              sheet) · notifications · voice. Safe-area top keeps it below
              the notch in PWA standalone. */}
          <header className="flex items-center gap-1.5 border-b border-border/60 pb-2 pl-2 pr-2 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] lg:hidden">
            {/* Conversations drawer */}
            <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-11 shrink-0 rounded-xl bg-foreground/5"
                  aria-label="Open conversations"
                >
                  <PanelLeft className="size-4" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-[86vw] max-w-[320px] gap-3 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]"
              >
                <SheetHeader className="sr-only">
                  <SheetTitle>Conversations</SheetTitle>
                </SheetHeader>
                <ConversationRail
                  conversations={conversations as ConversationRow[] | undefined}
                  selectedId={selectedId}
                  searchOpen={searchOpen}
                  onToggleSearch={() => {
                    setSearchOpen((o) => !o);
                    setSearchInput("");
                  }}
                  searchInput={searchInput}
                  onSearchInput={setSearchInput}
                  searchResults={searchResults as SearchResult[] | undefined}
                  searchLoading={searchResults === undefined && searchQ.trim().length >= 2}
                  armDeleteId={armDeleteId}
                  onArmDelete={(id) => {
                    setArmDeleteId(id);
                    setTimeout(
                      () => setArmDeleteId((cur) => (cur === id ? null : cur)),
                      2600,
                    );
                  }}
                  onDelete={(id) => {
                    setArmDeleteId(null);
                    void handleDeleteConversation(id);
                  }}
                  onSelect={openConversation}
                  onNewChat={handleNewChat}
                  sendDisabled={isAwaiting}
                  showContextCard={false}
                />
              </SheetContent>
            </Sheet>

            {/* Identity + academic context chip — the whole block is one
                button that opens the context sheet. */}
            <button
              type="button"
              onClick={() => setContextOpen(true)}
              aria-label="Change grade, stream or subject"
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xl border border-border/70 bg-foreground/[0.04] px-2 py-1.5 text-left transition-colors interactive-press active:border-primary/40"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary shadow-[0_0_18px_-8px_rgb(230_167_46/0.7)]">
                <Bot className="size-3.5" />
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="flex items-center gap-1 text-[11px] font-bold tracking-tight text-foreground">
                  <TutorMark className="text-[9px]" />
                  {t("tutor:title", { defaultValue: "LEARNYX TUTOR" })}
                </span>
                <span className="mt-px flex items-center gap-1 type-mono text-[9px] text-muted-foreground">
                  <span className="truncate">
                    {grade
                      ? t("tutor:ctxGrade", { defaultValue: "Grade {{g}}", g: grade })
                      : t("tutor:ctxAllGrades", { defaultValue: "Grade 9–12" })}
                    {" · "}
                    {stream === "social"
                      ? t("tutor:ctxStreamShortSocial", { defaultValue: "Social" })
                      : t("tutor:ctxStreamShortNatural", { defaultValue: "Natural" })}
                    {" · "}
                    {scopeSubject?.name ?? t("tutor:ctxAllSubjects", { defaultValue: "All subjects" })}
                  </span>
                  <ChevronDown className="ml-auto size-3 shrink-0 text-muted-foreground/60" />
                </span>
              </span>
            </button>

            <NotificationBell />

            {/* Voice output toggle — Talk to Learnyx */}
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "size-11 shrink-0 rounded-lg interactive-press sm:size-8 sm:rounded-lg",
                voiceOut ? "text-primary hover:text-primary" : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => changeVoiceOut(!voiceOut)}
              aria-label={voiceOut ? "Disable voice replies" : "Enable voice replies"}
              title={
                voiceOut
                  ? "Voice replies ON — the tutor reads answers aloud"
                  : "Voice replies OFF — tap to have the tutor read answers aloud"
              }
            >
              {voiceOut ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            </Button>
          </header>

          {/* Header — subject/context + actions (desktop) */}
          <header className="hidden items-center justify-between gap-3 border-b border-border/60 px-1 pb-3 pt-2 sm:px-2 lg:flex">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary shadow-[0_0_24px_-10px_rgb(230_167_46/0.7)]">
                <Bot className="size-4.5" />
              </div>
              <div className="min-w-0 leading-tight">
                <p className="flex items-center gap-1.5 text-sm font-bold tracking-tight">
                  <TutorMark className="text-xs" />
                  <span className="max-w-[360px] truncate">
                    {activeConversation?.title ??
                      t("tutor:title", { defaultValue: "LEARNYX TUTOR" })}
                  </span>
                  <span className="type-mono hidden text-[9px] font-semibold tracking-[0.26em] text-muted-foreground/45 sm:inline">
                    {t("tutor:studyRoom", { defaultValue: "STUDY ROOM" })}
                  </span>
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  {/* Grade switcher */}
                  <Select
                    value={grade ? String(grade) : "all"}
                    onValueChange={(v) => changeGrade(v === "all" ? null : Number(v))}
                  >
                    <SelectTrigger className="h-6 w-auto gap-1 rounded-lg border-0 bg-foreground/[0.05] px-2 type-mono text-[10px] text-muted-foreground">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        {t("tutor:ctxAllGrades", { defaultValue: "Grade 9–12" })}
                      </SelectItem>
                      {[9, 10, 11, 12].map((g) => (
                        <SelectItem key={g} value={String(g)}>
                          {t("tutor:ctxGrade", { defaultValue: "Grade {{g}}", g })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <span className="text-[10px] text-muted-foreground/40">·</span>
                  {/* Stream switcher */}
                  <Select
                    value={stream}
                    onValueChange={(v) => changeStream(v as "natural" | "social")}
                  >
                    <SelectTrigger className="h-6 w-auto gap-1 rounded-lg border-0 bg-foreground/[0.05] px-2 type-mono text-[10px] text-muted-foreground">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="natural">
                        {t("tutor:ctxNatural", { defaultValue: "Natural Science" })}
                      </SelectItem>
                      <SelectItem value="social">
                        {t("tutor:ctxSocial", { defaultValue: "Social Science" })}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="hidden text-[10px] text-muted-foreground/40 sm:inline">·</span>
                  {/* Subject switcher */}
                  <Select value={scopeSubjectId || "all"} onValueChange={setScopeSubjectId}>
                    <SelectTrigger className="h-6 w-auto gap-1 rounded-lg border-0 bg-foreground/[0.05] px-2 type-mono text-[10px] text-muted-foreground">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        {t("tutor:ctxAllSubjects", { defaultValue: "All subjects" })}
                      </SelectItem>
                      {streamSubjects.map((subject) => (
                        <SelectItem key={subject._id} value={subject._id}>
                          {subject.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {/* Grounded textbook indicator */}
                  {(contentId || activeConversation?.contentId) && discussing && (
                    <Badge className="h-6 gap-1 border-primary/15 bg-primary/10 px-2 font-mono text-[9px] text-primary">
                      <BookOpen className="size-2.5" />
                      <span className="max-w-[140px] truncate">{discussing}</span>
                    </Badge>
                  )}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {(activeConversation?.subjectId || scopeSubjectId) && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="hidden gap-1.5 rounded-lg font-mono text-[10px] text-muted-foreground hover:text-primary interactive-press md:flex"
                  onClick={() => {
                    const subjId = activeConversation?.subjectId ?? scopeSubjectId;
                    if (subjId) {
                      navigate(`/flashcards?subject=${subjId}&conversation=${selectedId ?? ""}`);
                    }
                  }}
                >
                  <Layers className="size-3" /> {t("tutor:actFlashcards", { defaultValue: "Make flashcards" })}
                </Button>
              )}
              {/* Voice output toggle — Talk to Learnyx */}
              <Button
                variant="ghost"
                size="icon"
                className={cn(
                  "size-8 rounded-lg interactive-press",
                  voiceOut ? "text-primary hover:text-primary" : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => changeVoiceOut(!voiceOut)}
                aria-label={voiceOut ? "Disable voice replies" : "Enable voice replies"}
                title={
                  voiceOut
                    ? "Voice replies ON — the tutor reads answers aloud"
                    : "Voice replies OFF — tap to have the tutor read answers aloud"
                }
              >
                {voiceOut ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
              </Button>
              {/* Study tools drawer toggle */}
              <Button
                variant="ghost"
                size="icon"
                className={cn(
                  "hidden size-8 rounded-lg interactive-press xl:flex",
                  toolsOpen ? "text-primary hover:text-primary" : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => changeToolsOpen(!toolsOpen)}
                aria-label={toolsOpen ? "Close study tools" : "Open study tools"}
                title="Study tools"
              >
                {toolsOpen ? <PanelRightClose className="size-4" /> : <PanelRightOpen className="size-4" />}
              </Button>
            </div>
          </header>

          {/* Mode bar — tabs with a sliding gold underline */}
          <ModeBar mode={mode} onModeChange={changeMode} disabled={isAwaiting} />

          {/* Guided Study Session bar */}
          {session && (
            <div className="border-b border-primary/15 bg-primary/[0.05] px-3 py-1.5 sm:px-4 sm:py-2">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  {SESSION_PHASES.map((phase, i) => (
                    <div
                      key={phase.id}
                      className={cn(
                        "h-1.5 w-8 rounded-full transition-colors sm:w-12",
                        session.running && i === session.phaseIndex
                          ? "bg-primary"
                          : i < session.phaseIndex
                            ? "bg-primary/40"
                            : "bg-foreground/10",
                      )}
                      title={phase.label}
                    />
                  ))}
                </div>
                <p className="type-mono flex-1 truncate text-[10px] text-foreground">
                  {session.running
                    ? `⚡ ${t("tutor:sessionPhase", { defaultValue: "Phase {{n}}: {{name}}", n: session.phaseIndex + 1, name: SESSION_PHASES[Math.min(session.phaseIndex, SESSION_PHASES.length - 1)].label })} · ${session.subjectName}`
                    : `✅ ${t("tutor:sessionDone", { defaultValue: "Session complete" })} · ${session.subjectName}`}
                </p>
                {session.running && (
                  <>
                    <span className="type-mono text-[11px] font-semibold text-primary">
                      {fmtCountdown(sessionRemainingSec)}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 rounded-lg bg-foreground/5 px-2.5 text-[10px] interactive-press"
                      onClick={() => void completeSession(session)}
                    >
                      {t("tutor:sessionEnd", { defaultValue: "End & save" })}
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Exam-mode transformation — the tutor becomes an examiner */}
          <AnimatePresence>
            {mode === "exam" && !session && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden border-b border-primary/15 bg-primary/[0.04]"
              >
                <div className="flex items-center gap-3 px-4 py-2">
                  <span className="flex items-center gap-1.5 type-mono text-[10px] font-bold uppercase tracking-[0.2em] text-primary">
                    <GraduationCap className="size-3.5" />
                    {t("tutor:examBanner", { defaultValue: "Exam Mode" })}
                  </span>
                  <span className="hidden truncate type-mono text-[10px] text-muted-foreground sm:block">
                    {t("tutor:examBannerSub", {
                      defaultValue: "Strict simulation · no hints · running score — commit before you see the answer.",
                    })}
                  </span>
                  <span className="flex-1" />
                  {examStartedAt && (
                    <span className="type-mono text-[11px] font-semibold tabular-nums text-primary">
                      {fmtCountdown(examElapsedSec)}
                    </span>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── CHAT CANVAS ── */}
          <div className="relative min-h-0 flex-1">
            <div
              ref={canvasRef}
              onScroll={handleCanvasScroll}
              className="absolute inset-0 overflow-y-auto"
              data-scroll-contain
            >
              <div className="mx-auto flex w-full max-w-[960px] flex-col gap-5 px-3.5 py-4 sm:gap-7 sm:px-8 sm:py-8">
                {selectedId === null ? (
                  <WelcomeRoom
                    displayName={profile?.displayName ?? null}
                    grade={grade}
                    streamLabel={
                      stream === "social"
                        ? t("tutor:ctxSocial", { defaultValue: "Social Science" })
                        : t("tutor:ctxNatural", { defaultValue: "Natural Science" })
                    }
                    streak={streakData?.currentStreak ?? 0}
                    level={levelData?.currentLevel ?? 1}
                    readiness={readiness}
                    weakest={weakest}
                    quizCount={quizCount}
                    missionSubjectId={weakestSubjectRow?._id ?? null}
                    onMissionContinue={() => {
                      if (!weakestSubjectRow) return;
                      setScopeSubjectId(weakestSubjectRow._id);
                      changeMode("learn");
                      void handleSend(
                        `Teach me the exam-critical fundamentals of ${weakestSubjectRow.name} step by step, with one worked example.`,
                        { subjectId: weakestSubjectRow._id, modeOverride: "learn" },
                      );
                    }}
                    onMissionQuiz={() => {
                      if (!weakestSubjectRow) return;
                      setScopeSubjectId(weakestSubjectRow._id);
                      changeMode("quiz");
                      void handleSend(
                        `Quiz me on ${weakestSubjectRow.name} — 5 adaptive questions, one at a time.`,
                        { subjectId: weakestSubjectRow._id, modeOverride: "quiz" },
                      );
                    }}
                    onSubjectPick={(subject) => {
                      setScopeSubjectId(subject._id);
                      changeMode("learn");
                      void handleSend(
                        `Give me a 5-minute overview of ${subject.name} — what does the national exam focus on?`,
                        { subjectId: subject._id, modeOverride: "learn" },
                      );
                    }}
                    onStudySession={() => {
                      const subject = weakestSubjectRow ?? streamSubjects[0];
                      if (subject) startSession(subject);
                    }}
                    onTrain={() => {
                      if (!weakestSubjectRow) return;
                      setScopeSubjectId(weakestSubjectRow._id);
                      changeMode("practice");
                      void handleSend(
                        `Start training me on ${weakestSubjectRow.name} — 10 exam-style questions, one at a time, grade each answer.`,
                        { subjectId: weakestSubjectRow._id, modeOverride: "practice" },
                      );
                    }}
                    disabled={isAwaiting}
                    starters={startersWithMock}
                    latestMock={latestMock as { totalScore: number } | null}
                    scopedTextbooks={scopedTextbooks}
                    contentId={contentId}
                    onGroundTextbook={groundTextbook}
                    onOpenReader={(id) => navigate(`/read/${id}`)}
                    onSendStarter={(prompt) => void handleSend(prompt)}
                  />
                ) : messages === undefined ? (
                  <div className="flex flex-col gap-5 py-2">
                    <SkeletonLine className="h-4 w-24" />
                    <div className="flex flex-col gap-2">
                      <SkeletonLine className="h-4 w-3/4" />
                      <SkeletonLine className="h-4 w-full" />
                      <SkeletonLine className="h-4 w-5/6" />
                    </div>
                    <SkeletonLine className="ml-auto h-16 w-1/2 rounded-2xl" />
                    <div className="flex flex-col gap-2">
                      <SkeletonLine className="h-4 w-2/3" />
                      <SkeletonLine className="h-4 w-4/5" />
                    </div>
                  </div>
                ) : (
                  <>
                    {messages.map((message: MessageDoc, i: number) =>
                      message.role === "user" ? (
                        <UserMessage
                          key={message._id}
                          message={message as MessageDoc}
                          index={i}
                          editing={editing}
                          onEditStart={onEditStart}
                          onEditChange={onEditChange}
                          onEditCancel={onEditCancel}
                          onEditSave={saveEdit}
                          onEditBranch={branchEdit}
                          onCopy={handleCopy}
                          onRetryFrom={retryFrom}
                          onDeleteFrom={deleteFrom}
                          busy={busy}
                        />
                      ) : (
                        <AssistantMessage
                          key={message._id}
                          message={message as MessageDoc}
                          index={i}
                          isLast={message._id === (lastAssistantId as never)}
                          copiedId={copiedId}
                          onCopy={handleCopy}
                          onRegenerate={handleRegenerate}
                          onReadAloud={speak}
                          onContinue={onContinue}
                          regenerating={regenerating}
                          source={groundSource}
                        />
                      ),
                    )}

                    {/* Contextual study moves under the latest answer */}
                    {!isAwaiting && !sending && lastAssistantId && (
                      <ActionChips
                        canOpenSource={Boolean(contentId || activeConversation?.contentId)}
                        canMakeNotes={Boolean(
                          (activeConversation?.subjectId ?? scopeSubjectId) && selectedId,
                        )}
                        disabled={isAwaiting}
                        onOpenSource={() => {
                          const id = contentId ?? activeConversation?.contentId;
                          if (id) navigate(`/read/${id}`);
                        }}
                        onSimplify={() =>
                          void handleSend(
                            "Explain that more deeply — go one level below what you just covered, with a concrete example.",
                            { modeOverride: "learn" },
                          )
                        }
                        onQuiz={() =>
                          void handleSend(
                            "Quiz me on that topic — 5 adaptive questions, one at a time.",
                            { modeOverride: "quiz" },
                          )
                        }
                        onFlashcards={() => {
                          const subjId = activeConversation?.subjectId ?? scopeSubjectId;
                          if (subjId) {
                            navigate(`/flashcards?subject=${subjId}&conversation=${selectedId ?? ""}`);
                          } else {
                            toast.error("Scope the chat to a subject first — flashcards are filed per subject.");
                          }
                        }}
                        onNotes={() => void makeNotes()}
                        onDifferently={() =>
                          void handleSend(
                            "Explain that differently — use a different approach or analogy.",
                            { modeOverride: "learn" },
                          )
                        }
                      />
                    )}
                  </>
                )}

                {/* Optimistic user message */}
                <AnimatePresence>
                  {sending && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      className="flex flex-col items-end gap-1"
                    >
                      <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md border border-primary/20 bg-primary/[0.08] px-4 py-3 text-[14.5px] leading-7 sm:max-w-[75%]">
                        {sending.content}
                      </div>
                      <span className="px-1 type-mono text-[10px] text-muted-foreground/40">
                        {t("tutor:you", { defaultValue: "you" })}
                        {sending.edited ? ` · ${t("tutor:editedLabel", { defaultValue: "edited" })}` : ""} ·{" "}
                        {t("tutor:sending", { defaultValue: "sending…" })}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Queue status card — live position while the turn waits */}
                <AnimatePresence>
                  {showQueueCard && (
                    <QueueCard
                      position={queuePosition}
                      etaSeconds={queueEta}
                      failed={false}
                      onResend={() => {}}
                    />
                  )}
                  {showQueueFailed && (
                    <QueueCard
                      position={queuePosition}
                      etaSeconds={queueEta}
                      failed
                      onResend={resendFailedTurn}
                    />
                  )}
                </AnimatePresence>

                {/* Thinking indicator */}
                <AnimatePresence>
                  {(isAwaiting || regenerating) && (
                    <ThinkingIndicator
                      modeLabel={regenerating && !isAwaiting ? "Regenerating" : modeLabel}
                      queueStatus={
                        queuedTurn && queuedTurn.conversationId === (selectedId ?? "")
                          ? {
                              position: queuePosition,
                              etaSeconds: queueEta,
                            }
                          : null
                      }
                    />
                  )}
                </AnimatePresence>

                {/* Follow-up suggestions + mini-check */}
                {selectedId && !isAwaiting && !sending && (followUps.length > 0 || miniCheck) && (
                  <FollowUpsAndMiniCheck
                    followUps={followUps}
                    miniCheck={miniCheck}
                    miniCheckAnswer={miniCheckAnswer}
                    onMiniCheckAnswer={setMiniCheckAnswer}
                    onMiniCheckRetry={() => setMiniCheckAnswer(null)}
                    onSendFollowUp={(q) => void handleSend(q)}
                  />
                )}
              </div>
            </div>

            {/* Scroll-to-bottom pill — appears only when you're away from the latest */}
            <AnimatePresence>
              {newBelow && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, y: 8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => scrollToBottom(true)}
                  className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-primary/30 bg-background/90 px-3.5 py-1.5 text-[11px] font-semibold text-foreground shadow-[0_8px_30px_-10px_rgb(230_167_46/0.5)] backdrop-blur-md transition-colors hover:border-primary/50 sm:bottom-4"
                >
                  <ChevronDown className="size-3.5 text-primary" />
                  {t("tutor:newMessages", { defaultValue: "New messages" })}
                </motion.button>
              )}
            </AnimatePresence>
          </div>

          {/* ── STUDY COMPOSER ── */}
          <Composer
            input={input}
            onInputChange={setInput}
            inputRef={inputRef}
            fileInputRef={fileInputRef}
            onFilesPicked={(files) => void handleAttach(files)}
            images={images}
            docs={docs}
            attaching={attaching}
            onAttachClick={() => fileInputRef.current?.click()}
            onRemoveImage={(i) => setImages((prev) => prev.filter((_, j) => j !== i))}
            onRemoveDoc={(i) => setDocs((prev) => prev.filter((_, j) => j !== i))}
            onSend={() => void handleSend()}
            isAwaiting={isAwaiting}
            speech={speech}
            entitlements={entitlements as ComposerEntitlements}
            groundedTitle={discussing}
            onClearGrounded={() => setContentId(null)}
            textbooks={scopedTextbooks}
            activeTextbookId={activeTextbookId}
            onPickTextbook={groundTextbook}
          />
        </section>

        {/* ── Study tools drawer (xl+) — collapsible, never wastes space ── */}
        <AnimatePresence initial={false}>
          {toolsOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 300, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="hidden min-h-0 shrink-0 overflow-hidden xl:block"
              aria-label="Study tools"
            >
              <div className="flex h-full w-[300px] flex-col border-l border-border/60 pl-4">
                <div className="flex items-center justify-between pb-2 pt-1">
                  <p className="type-mono text-[9px] font-bold uppercase tracking-[0.24em] text-muted-foreground/70">
                    {t("tutor:toolsTitle", { defaultValue: "Study tools" })}
                  </p>
                  <button
                    type="button"
                    onClick={() => changeToolsOpen(false)}
                    aria-label="Close study tools"
                    className="flex size-6 cursor-pointer items-center justify-center rounded-lg text-muted-foreground/60 transition-colors hover:bg-foreground/5 hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>

                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pb-4 pr-0.5" data-scroll-contain>
                  {/* Grounded document */}
                  {discussing && (
                    <div className="glass-soft rounded-xl p-3">
                      <p className="type-mono text-[9px] font-bold uppercase tracking-[0.2em] text-primary/80">
                        📖 {t("tutor:toolsGrounded", { defaultValue: "Grounded on" })}
                      </p>
                      <p className="mt-1.5 line-clamp-2 text-xs font-semibold text-foreground">
                        {discussing}
                      </p>
                      {(contentId ?? activeConversation?.contentId) && (
                        <button
                          type="button"
                          onClick={() => {
                            const id = contentId ?? activeConversation?.contentId;
                            if (id) navigate(`/read/${id}`);
                          }}
                          className="mt-2 flex cursor-pointer items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                        >
                          {t("tutor:toolsOpenReader", { defaultValue: "Open in Reader" })} →
                        </button>
                      )}
                    </div>
                  )}

                  {/* Textbook shelf — switch grounding mid-conversation */}
                  {scopedTextbooks.length > 0 && (
                    <div>
                      <p className="px-0.5 pb-1.5 type-mono text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground/60">
                        {t("tutor:toolsShelf", { defaultValue: "Textbook shelf" })}
                      </p>
                      <div className="space-y-1">
                        {scopedTextbooks.map((book) => (
                          <button
                            key={book._id}
                            type="button"
                            onClick={() => groundTextbook(book)}
                            className={cn(
                              "flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] transition-colors hover:bg-primary/10",
                              activeTextbookId === book._id
                                ? "bg-primary/10 text-primary"
                                : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            <BookOpen className="size-3.5 shrink-0 opacity-70" />
                            <span className="truncate font-medium">{book.title}</span>
                            <span className="ml-auto shrink-0 type-mono text-[9px] opacity-60">G{book.grade}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quick actions */}
                  <div>
                    <p className="px-0.5 pb-1.5 type-mono text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground/60">
                      {t("tutor:toolsActions", { defaultValue: "Quick actions" })}
                    </p>
                    <div className="space-y-1">
                      {[
                        {
                          icon: Layers,
                          label: t("tutor:actFlashcards", { defaultValue: "Make flashcards" }),
                          onClick: () => {
                            const subjId = activeConversation?.subjectId ?? scopeSubjectId;
                            if (subjId) {
                              navigate(`/flashcards?subject=${subjId}&conversation=${selectedId ?? ""}`);
                            } else {
                              toast.error("Scope the chat to a subject first.");
                            }
                          },
                        },
                        {
                          icon: FileText,
                          label: t("tutor:actNotes", { defaultValue: "Make notes" }),
                          onClick: () => void makeNotes(),
                        },
                        {
                          icon: Timer,
                          label: t("tutor:sessionCta", { defaultValue: "Start 30-min Study Session" }),
                          onClick: () => {
                            const subject =
                              (scopeSubject ??
                              weakestSubjectRow ??
                              streamSubjects[0]) ?? null;
                            if (subject) startSession(subject);
                          },
                        },
                        {
                          icon: Bookmark,
                          label: t("tutor:toolsLibrary", { defaultValue: "Open library" }),
                          onClick: () => navigate("/dashboard"),
                        },
                      ].map((action) => {
                        const Icon = action.icon;
                        return (
                          <button
                            key={action.label}
                            type="button"
                            onClick={action.onClick}
                            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-foreground"
                          >
                            <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                              <Icon className="size-3" />
                            </span>
                            <span className="truncate">{action.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      <SessionCompleteModal
        complete={sessionComplete}
        onClose={() => {
          setSessionComplete(null);
          setSession(null);
        }}
      />

      {/* MOBILE 3.0 — academic context sheet (grade · stream · subject ·
          textbook grounding), opened from the compact header chip. */}
      <AcademicContextSheet
        open={contextOpen}
        onOpenChange={setContextOpen}
        grade={grade}
        onGradeChange={changeGrade}
        stream={stream}
        onStreamChange={changeStream}
        subjects={streamSubjects}
        scopeSubjectId={scopeSubjectId}
        onSubjectPick={(subjectId) => {
          setScopeSubjectId(subjectId ?? "");
          setContextOpen(false);
        }}
        concise={concise}
        onConciseChange={changeConcise}
        textbooks={scopedTextbooks}
        activeTextbookId={activeTextbookId}
        onGroundTextbook={groundTextbook}
      />

      <PremiumPrompt
        open={capPromptOpen}
        onOpenChange={setCapPromptOpen}
        reason="daily_limit_reached"
      />
    </DashboardShell>
  );
}

// ── Mode tabs — Learn / Practice / Exam / Revision / Solve / Quiz as calm
// text tabs with a sliding gold underline. The bar scrolls on phones
// (icon stacked over compact label); whatever mode is current is always
// scrolled into view (mode persists across visits). ──────────────────────

function ModeBar({
  mode,
  onModeChange,
  disabled,
}: {
  mode: TutorMode;
  onModeChange: (mode: TutorMode) => void;
  disabled: boolean;
}) {
  const active = MODES.find((m) => m.id === mode) ?? MODES[0];
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [mode]);
  return (
    <div className="flex items-center gap-3 border-b border-border/60 px-2 sm:px-3">
      <div
        className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label="Tutor mode"
      >
        {MODES.map((m) => {
          const isActive = m.id === mode;
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              ref={isActive ? activeRef : undefined}
              type="button"
              role="tab"
              aria-selected={isActive}
              disabled={disabled}
              onClick={() => onModeChange(m.id)}
              className={cn(
                "relative shrink-0 cursor-pointer font-semibold transition-colors",
                "flex flex-col items-center gap-0.5 px-2.5 py-2 text-[10px] sm:flex-row sm:gap-0 sm:px-3 sm:py-2.5 sm:text-xs",
                "disabled:cursor-not-allowed disabled:opacity-50",
                isActive ? "text-foreground" : "text-muted-foreground/70 hover:text-foreground",
              )}
            >
              <Icon
                className={cn(
                  "size-3.5 shrink-0 sm:hidden",
                  isActive ? "text-primary" : "opacity-70",
                )}
              />
              {m.label}
              {isActive && (
                <motion.span
                  layoutId="tutor-mode-underline"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                  className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-primary shadow-[0_0_8px_rgb(230_167_46/0.55)] sm:inset-x-2.5"
                />
              )}
            </button>
          );
        })}
      </div>
      <AnimatePresence mode="wait">
        <motion.p
          key={active.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="hidden shrink-0 type-mono text-[10px] text-muted-foreground/60 xl:block"
        >
          {active.hint}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}
