// ═══════════════════════════════════════════════════════════════════════
// TutorRoom — the message stream pieces
//
// Assistant replies are typography on the canvas with a ✦ LEARNYX TUTOR
// byline (the shared Learnyx Math Renderer typesets them — the EXACT same
// markdown/math pipeline as the old room, imported from @/components/math
// — never reimplemented here). User turns are the only bubbles.
//
// The QueueCard is the honest rate-limit surface: when every provider is
// busy the turn is queued in Convex (aiRouter) and this card shows the
// live position/ETA; if the worker ever gives up it flips to a failed
// state whose single action RESENDS the user's exact typed text.
//
// All components are memoized — stable handler props from TutorRoom let a
// copy/hover/edit re-render one message instead of re-parsing the whole
// conversation's markdown.
// ═══════════════════════════════════════════════════════════════════════

import { memo, useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Copy,
  Edit3,
  FileText,
  Layers,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  RefreshCw,
  Share2,
  Sparkles,
  Target,
  Trash2,
  Volume2,
  XCircle,
  Zap,
  Clock3,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { clockTime } from "@/lib/dates";
import { AiText, mathToPlainText } from "@/components/math";
import { formatBytes } from "@/lib/tutorFiles";
import { cn } from "@/lib/utils";
import {
  GitBranchGlyph,
  MODES,
  MsgAction,
  TutorMark,
  type MessageDoc,
  type TutorMode,
} from "./tutorCore";

// ── Thinking — "✦ Learnyx is thinking" with three subtle dots. Flat on
// the canvas: no bubble, no border, no scan lines. Queue-aware. ──────────

export function ThinkingIndicator({
  modeLabel,
  queueStatus,
}: {
  modeLabel: string;
  queueStatus?: { position: number; etaSeconds: number } | null;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-wrap items-center gap-2.5 pl-7"
    >
      <TutorMark className="text-sm" />
      <span className="type-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground/80">
        {queueStatus
          ? "Tutor is thinking… (high demand, hang tight)"
          : "Learnyx is thinking"}
      </span>
      <span className="flex items-center gap-1" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            animate={{ opacity: [0.25, 1, 0.25] }}
            transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.22, ease: "easeInOut" }}
            className="size-1 rounded-full bg-primary"
          />
        ))}
      </span>
      <span className="type-mono text-[10px] text-muted-foreground/40">· {modeLabel}</span>
      {queueStatus && (
        <span className="type-mono text-[10px] text-primary/70">
          · position {queueStatus.position} · ~{Math.max(5, queueStatus.etaSeconds)}s
        </span>
      )}
    </motion.div>
  );
}

// ── Queue status card — the rate-limit UX, upgraded from the old room's
// one-line indicator. Honest, calm, and never loses the user's text: the
// failed state's single action resends the exact original message. ───────

export function QueueCard({
  position,
  etaSeconds,
  failed,
  onResend,
}: {
  position: number;
  etaSeconds: number;
  failed: boolean;
  onResend: () => void;
}) {
  const { t } = useTranslation("tutor");
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      role="status"
      className={cn(
        "ml-2 flex max-w-[560px] flex-col gap-1.5 rounded-2xl border p-3.5 sm:ml-7",
        failed
          ? "border-destructive/30 bg-destructive/[0.06]"
          : "border-primary/25 bg-primary/[0.05]",
      )}
    >
      <p className="flex items-center gap-2 type-mono text-[10px] font-bold uppercase tracking-[0.18em]">
        {!failed && (
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-primary" />
          </span>
        )}
        <span className={failed ? "text-destructive" : "text-primary"}>
          {failed
            ? t("tutor:queueFailedTitle", { defaultValue: "Queue gave up on this turn" })
            : t("tutor:queueCardTitle", { defaultValue: "High demand — you're in the queue" })}
        </span>
      </p>
      <p className="type-body text-xs leading-5 text-muted-foreground">
        {failed
          ? t("tutor:queueFailedBody", {
              defaultValue:
                "The tutor stayed too busy to answer that one. Your message is safe — resend it and the tutor will take it fresh.",
            })
          : t("tutor:queueCardBody", {
              defaultValue:
                "Every tutor slot is busy right now. Your question is holding position {{position}} — the reply lands here automatically (~{{eta}}s). Leaving this tab open is safe; the turn is saved on the server.",
              position,
              eta: Math.max(5, etaSeconds),
            })}
      </p>
      {failed && (
        <Button size="sm" className="mt-1 w-fit rounded-xl interactive-press" onClick={onResend}>
          <RefreshCw className="size-3.5" />
          {t("tutor:queueResend", { defaultValue: "Resend my message" })}
        </Button>
      )}
    </motion.div>
  );
}

// ── Assistant message — typography on the canvas, not a floating card ───

export const AssistantMessage = memo(function AssistantMessage({
  message,
  index,
  isLast,
  copiedId,
  onCopy,
  onRegenerate,
  onReadAloud,
  onContinue,
  regenerating,
  source,
}: {
  message: MessageDoc;
  index: number;
  isLast: boolean;
  copiedId: string | null;
  onCopy: (message: MessageDoc) => void;
  onRegenerate: () => void;
  onReadAloud: (content: string) => void;
  onContinue: () => void;
  regenerating: boolean;
  /** Honest textbook provenance — present only when the chat is grounded. */
  source?: { contentId: string; title: string } | null;
}) {
  const { t } = useTranslation("tutor");
  const navigate = useNavigate();
  const copied = copiedId === message._id;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.02 * Math.min(index, 6), ease: [0.22, 1, 0.36, 1] }}
      className="group/msg flex flex-col gap-1.5"
    >
      {/* Byline */}
      <div className="flex items-center gap-2 pl-0.5">
        <TutorMark className="text-xs" />
        <span className="type-mono text-[10px] font-bold uppercase tracking-[0.24em] text-primary/90">
          Learnyx Tutor
        </span>
      </div>

      {/* Grounded textbook source — honest provenance, opens the real file */}
      {source && (
        <button
          type="button"
          onClick={() => navigate(`/read/${source.contentId}`)}
          title={t("tutor:openInReader", { defaultValue: "Open in Reader" })}
          className="flex w-fit max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-primary/20 bg-primary/[0.06] py-1 pl-2 pr-2.5 text-[10.5px] font-medium text-primary/90 transition-colors hover:border-primary/40 hover:bg-primary/10"
        >
          <BookOpen className="size-3 shrink-0" />
          <span className="max-w-[240px] truncate">{source.title}</span>
          <span className="type-mono text-[9px] text-muted-foreground/50">READER</span>
        </button>
      )}

      {/* Body — professional math + markdown typesetting via the shared
          Learnyx Math Renderer. min-w-0 keeps narrow phones overflow-safe;
          display equations scroll horizontally inside their own container;
          a comfortable reading measure on wide desks. */}
      <div className="min-w-0 pl-0.5 text-[14.5px] leading-7 text-foreground/90 xl:max-w-[820px]">
        <AiText text={message.content} />
      </div>

      {/* Hover actions — touch devices have no hover: keep the row visible
          there so copy/retry/listen stay reachable. */}
      <div
        className={cn(
          "-ml-1 flex flex-wrap items-center gap-0.5 pl-0.5 transition-opacity duration-200",
          "opacity-0 group-hover/msg:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100",
          isLast && "opacity-100",
        )}
      >
        <MsgAction
          icon={copied ? CheckCircle2 : Copy}
          label={copied
            ? t("tutor:copied", { defaultValue: "Copied" })
            : t("tutor:copy", { defaultValue: "Copy" })}
          onClick={() => onCopy(message)}
          active={copied}
        />
        {isLast && (
          <MsgAction
            icon={RefreshCw}
            label={t("tutor:retry", { defaultValue: "Retry" })}
            onClick={onRegenerate}
            spinning={regenerating}
            disabled={regenerating}
          />
        )}
        <MsgAction
          icon={Volume2}
          label={t("tutor:listen", { defaultValue: "Listen" })}
          onClick={() => onReadAloud(message.content)}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="More actions"
              className="flex cursor-pointer items-center rounded-lg px-1.5 py-1 text-muted-foreground/60 transition-colors hover:bg-primary/10 hover:text-foreground"
            >
              <MoreHorizontal className="size-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            <DropdownMenuItem onClick={onContinue}>
              <Zap className="size-3.5" /> Continue where you stopped
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate("/notes")}>
              <NotebookPen className="size-3.5" /> Open notes
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onReadAloud(message.content)}>
              <Volume2 className="size-3.5" /> Read aloud
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                const text = mathToPlainText(message.content).slice(0, 400);
                if (navigator.share) {
                  void navigator.share({ title: "Learnyx Tutor", text }).catch(() => {});
                } else {
                  void navigator.clipboard.writeText(text);
                  toast.success("Answer copied — ready to share.");
                }
              }}
            >
              <Share2 className="size-3.5" /> Share answer
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="ml-1.5 type-mono text-[10px] text-muted-foreground/40">
          {clockTime(message.createdAt)}
        </span>
      </div>
    </motion.div>
  );
});

// ── User message — the only bubble in the room. Subtle primary-tinted,
// right aligned. Hover: copy · edit · more (edit & branch, retry from
// here, delete from here). Editing transforms the bubble into an inline
// editor. ────────────────────────────────────────────────────────────────

export const UserMessage = memo(function UserMessage({
  message,
  index,
  editing,
  onEditStart,
  onEditChange,
  onEditCancel,
  onEditSave,
  onEditBranch,
  onCopy,
  onRetryFrom,
  onDeleteFrom,
  busy,
}: {
  message: MessageDoc;
  index: number;
  editing: { messageId: string; content: string; branch: boolean } | null;
  onEditStart: (message: MessageDoc, branch: boolean) => void;
  onEditChange: (content: string) => void;
  onEditCancel: () => void;
  onEditSave: (message: MessageDoc, content: string) => void;
  onEditBranch: (message: MessageDoc, content: string) => void;
  onCopy: (message: MessageDoc) => void;
  onRetryFrom: (message: MessageDoc) => void;
  onDeleteFrom: (message: MessageDoc) => void;
  busy: boolean;
}) {
  const { t } = useTranslation("tutor");
  const isEditing = editing?.messageId === message._id;
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(
        textareaRef.current.value.length,
        textareaRef.current.value.length,
      );
    }
  }, [isEditing]);

  if (isEditing) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-end"
      >
        <div className="w-full max-w-[85%] rounded-2xl rounded-br-md border border-primary/40 bg-primary/[0.07] p-3 shadow-[0_0_0_1px_rgb(230_167_46/0.12)] sm:max-w-[75%]">
          <textarea
            ref={textareaRef}
            value={editing?.content ?? ""}
            onChange={(e) => onEditChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                if (editing && editing.content.trim() && !busy) {
                  if (editing.branch) onEditBranch(message, editing.content);
                  else onEditSave(message, editing.content);
                }
              }
              if (e.key === "Escape") onEditCancel();
            }}
            rows={Math.min(6, (editing?.content ?? "").split("\n").length + 1)}
            className="w-full resize-none bg-transparent text-[14px] leading-6 text-foreground outline-none placeholder:text-muted-foreground/50"
            placeholder="Rewrite your message…"
          />
          <p className="mt-1 type-mono text-[9.5px] text-muted-foreground/60">
            {editing?.branch
              ? t("tutor:branchHint", {
                  defaultValue:
                    "A new branch is created — the original conversation stays untouched.",
                })
              : message.images?.length
                ? t("tutor:editKeepImages", {
                    defaultValue: "Your attached images will be kept.",
                  })
                : t("tutor:editHint", {
                    defaultValue: "The tutor re-answers from this point.",
                  })}
          </p>
          <div className="mt-2.5 flex items-center justify-end gap-2">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 rounded-lg px-2.5 text-xs"
              onClick={onEditCancel}
            >
              {t("tutor:editCancel", { defaultValue: "Cancel" })}
            </Button>
            {editing?.branch ? (
              <Button
                size="sm"
                className="h-7 rounded-lg px-3 text-xs interactive-press"
                disabled={!editing.content.trim() || busy}
                onClick={() => onEditBranch(message, editing.content)}
              >
                <GitBranchGlyph /> {t("tutor:branchCreate", { defaultValue: "Create branch" })}
              </Button>
            ) : (
              <Button
                size="sm"
                className="h-7 rounded-lg px-3 text-xs interactive-press"
                disabled={!editing.content.trim() || busy}
                onClick={() => onEditSave(message, editing?.content ?? "")}
              >
                <RefreshCw className="size-3" />
                {t("tutor:editResend", { defaultValue: "Save & resend" })}
              </Button>
            )}
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.02 * Math.min(index, 6), ease: [0.22, 1, 0.36, 1] }}
      className="group/msg flex flex-col items-end gap-1"
    >
      <div className="max-w-[85%] rounded-2xl rounded-br-md border border-primary/20 bg-primary/[0.08] px-4 py-3 sm:max-w-[75%]">
        {message.images && message.images.length > 0 && (
          <div className="mb-2 flex flex-wrap justify-end gap-2">
            {message.images.map((src, i) => (
              <img
                key={i}
                src={src}
                alt="Attached study material"
                className="max-h-44 max-w-full rounded-xl border border-primary/20 object-cover"
              />
            ))}
          </div>
        )}
        {message.files && message.files.length > 0 && (
          <div className="mb-2 flex flex-wrap justify-end gap-1.5">
            {message.files.map((file, i) => (
              <span
                key={i}
                className="flex max-w-full items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/10 px-2 py-1 text-[11px] font-medium text-primary"
                title={`${file.name} · ${formatBytes(file.size)}${file.pages ? ` · ${file.pages} pages` : ""} · read by your tutor`}
              >
                <FileText className="size-3 shrink-0" />
                <span className="max-w-[160px] truncate sm:max-w-[220px]">{file.name}</span>
                {file.pages ? (
                  <span className="type-mono shrink-0 text-[9px] opacity-70">p{file.pages}</span>
                ) : null}
                <span className="type-mono shrink-0 text-[9px] opacity-70">{formatBytes(file.size)}</span>
              </span>
            ))}
          </div>
        )}
        <p className="whitespace-pre-wrap break-words text-[14.5px] leading-7 text-foreground">
          {message.content}
        </p>
      </div>

      {/* Hover actions — on touch devices there is no hover, so the row is
          always visible there (copy/edit are otherwise unreachable). */}
      <div className="flex items-center gap-0.5 opacity-0 transition-opacity duration-200 group-hover/msg:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
        <MsgAction
          icon={Copy}
          label={t("tutor:copy", { defaultValue: "Copy" })}
          onClick={() => onCopy(message)}
        />
        <MsgAction
          icon={Pencil}
          label={t("tutor:edit", { defaultValue: "Edit" })}
          onClick={() => onEditStart(message, false)}
          disabled={busy}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="More actions"
              className="flex cursor-pointer items-center rounded-lg px-1.5 py-1 text-muted-foreground/60 transition-colors hover:bg-primary/10 hover:text-foreground"
            >
              <MoreHorizontal className="size-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onClick={() => onEditStart(message, true)}>
              <Edit3 className="size-3.5" /> Edit &amp; branch
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onRetryFrom(message)} disabled={busy}>
              <RefreshCw className="size-3.5" /> Retry from here
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => onDeleteFrom(message)}
              disabled={busy}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="size-3.5" /> Delete from here
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="ml-1.5 type-mono text-[10px] text-muted-foreground/40">
          {t("tutor:you", { defaultValue: "you" })} · {clockTime(message.createdAt)}
        </span>
      </div>
    </motion.div>
  );
});

// ── Contextual action chips — under the latest assistant answer. Every
// AI answer becomes a study workflow. ────────────────────────────────────

export function ActionChips({
  canOpenSource,
  canMakeNotes,
  onSimplify,
  onQuiz,
  onFlashcards,
  onNotes,
  onDifferently,
  onOpenSource,
  disabled,
}: {
  canOpenSource: boolean;
  canMakeNotes: boolean;
  onSimplify: () => void;
  onQuiz: () => void;
  onFlashcards: () => void;
  onNotes: () => void;
  onDifferently: () => void;
  onOpenSource: () => void;
  disabled: boolean;
}) {
  const { t } = useTranslation("tutor");
  const chips: {
    key: string;
    label: string;
    icon: React.ElementType;
    onClick: () => void;
    show: boolean;
  }[] = [
    { key: "source", label: t("tutor:actSource", { defaultValue: "Open source" }), icon: BookOpen, onClick: onOpenSource, show: canOpenSource },
    { key: "simplify", label: t("tutor:actSimplify", { defaultValue: "Explain deeper" }), icon: Sparkles, onClick: onSimplify, show: true },
    { key: "quiz", label: t("tutor:actQuiz", { defaultValue: "Quiz me" }), icon: Target, onClick: onQuiz, show: true },
    { key: "cards", label: t("tutor:actFlashcards", { defaultValue: "Make flashcards" }), icon: Layers, onClick: onFlashcards, show: true },
    { key: "notes", label: t("tutor:actNotes", { defaultValue: "Make notes" }), icon: FileText, onClick: onNotes, show: canMakeNotes },
    { key: "differently", label: t("tutor:actDifferently", { defaultValue: "Explain differently" }), icon: Compass, onClick: onDifferently, show: true },
  ];

  return (
    <div className="flex flex-wrap gap-1.5 pt-1">
      {chips
        .filter((chip) => chip.show)
        .map((chip) => {
          const Icon = chip.icon;
          return (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClick}
              disabled={disabled}
              className="group flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/15 bg-primary/[0.05] px-3 py-1.5 text-[11px] font-medium text-muted-foreground transition-all hover:border-primary/40 hover:bg-primary/10 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 interactive-press"
            >
              <Icon className="size-3 text-primary/80 transition-colors group-hover:text-primary" />
              {chip.label}
            </button>
          );
        })}
    </div>
  );
}

// ── Follow-up suggestions + mini-check — the post-answer study loop ─────

export function FollowUpsAndMiniCheck({
  followUps,
  miniCheck,
  miniCheckAnswer,
  onMiniCheckAnswer,
  onMiniCheckRetry,
  onSendFollowUp,
}: {
  followUps: string[];
  miniCheck: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  } | null;
  miniCheckAnswer: number | null;
  onMiniCheckAnswer: (idx: number) => void;
  onMiniCheckRetry: () => void;
  onSendFollowUp: (q: string) => void;
}) {
  const { t } = useTranslation("tutor");
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col gap-3 px-1"
    >
      {followUps.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {followUps.map((q, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onSendFollowUp(q)}
              className="cursor-pointer rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-foreground interactive-press"
            >
              <span className="mr-1.5 font-mono text-[9px] text-primary/60">→</span>
              {q}
            </button>
          ))}
        </div>
      )}

      {miniCheck && (
        <div className="rounded-2xl border border-primary/15 bg-primary/[0.03] p-3">
          {miniCheckAnswer === null ? (
            <>
              <p className="flex items-center gap-2 text-xs font-semibold text-primary">
                <Sparkles className="size-3.5" />
                {t("tutor:miniCheck", { defaultValue: "Test yourself — quick check" })}
              </p>
              <AiText text={miniCheck.question} className="mt-2 text-sm text-foreground/90" />
              <div className="mt-3 flex flex-col gap-1.5">
                {miniCheck.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onMiniCheckAnswer(idx)}
                    className="cursor-pointer rounded-lg border border-border/70 bg-transparent px-3 py-2 text-left text-xs transition-colors hover:border-primary/30 hover:bg-primary/5"
                  >
                    <span className="mr-2 font-mono text-[10px] text-muted-foreground">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <AiText text={opt} as="span" />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div
              className={cn(
                "rounded-xl border px-3 py-2.5",
                miniCheckAnswer === miniCheck.correctIndex
                  ? "border-emerald-400/25 bg-emerald-400/5"
                  : "border-rose-400/25 bg-rose-400/5",
              )}
            >
              <p className="flex items-center gap-2 text-xs font-bold">
                {miniCheckAnswer === miniCheck.correctIndex ? (
                  <>
                    <CheckCircle2 className="size-4 text-emerald-300" />{" "}
                    {t("tutor:miniCorrect", { defaultValue: "Correct!" })}
                  </>
                ) : (
                  <>
                    <XCircle className="size-4 text-rose-300" />{" "}
                    {t("tutor:miniWrong", { defaultValue: "Not quite." })}
                  </>
                )}
              </p>
              <AiText text={miniCheck.explanation} className="mt-1 text-xs text-muted-foreground" />
              <button
                type="button"
                onClick={onMiniCheckRetry}
                className="mt-2 flex cursor-pointer items-center gap-1 text-[10px] text-primary hover:underline"
              >
                <Clock3 className="size-3" />
                {t("tutor:miniRetry", { defaultValue: "Try again" })}
              </button>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}

/** Mode label helper shared with the thinking indicator. */
export function modeLabelFor(mode: TutorMode): string {
  return MODES.find((m) => m.id === mode)?.label ?? "Learn";
}
