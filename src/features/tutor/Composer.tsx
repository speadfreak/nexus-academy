// ═══════════════════════════════════════════════════════════════════════
// TutorRoom — the study composer
//
// The single most-used surface in the room. Grows with the question, keeps
// its tools visible (image/document attach, textbook grounding, voice),
// shows the grounded-context chip and the free-tier counter, sends with
// Enter.
//
// MOBILE 3.0 COORDINATED BOTTOM DOCK (kept exactly): the composer's bottom
// padding reserves the footprint of everything below it in one shared
// stack — the Vibe Player offset, the player's real height
// (--music-player-h / bar variant on ≥sm) and the keyboard height (--kb-h)
// — so composer, player and keyboard can never collide. 16px input font on
// phones so iOS Safari never zoom-jumps on focus.
// ═══════════════════════════════════════════════════════════════════════

import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, BookOpen, FileText, Mic, MicOff, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatBytes, MAX_DOCS_PER_MESSAGE, type TutorFileExtraction } from "@/lib/tutorFiles";
import { cn } from "@/lib/utils";

export type ComposerEntitlements = {
  premiumAccess: boolean;
  tutorRemainingToday: number;
  tutorDailyLimit: number;
} | null | undefined;

export function Composer({
  input,
  onInputChange,
  inputRef,
  fileInputRef,
  onFilesPicked,
  images,
  docs,
  attaching,
  onAttachClick,
  onRemoveImage,
  onRemoveDoc,
  onSend,
  isAwaiting,
  speech,
  entitlements,
  groundedTitle,
  onClearGrounded,
  textbooks,
  activeTextbookId,
  onPickTextbook,
}: {
  input: string;
  onInputChange: (v: string) => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFilesPicked: (files: FileList | null) => void;
  images: string[];
  docs: TutorFileExtraction[];
  attaching: boolean;
  onAttachClick: () => void;
  onRemoveImage: (i: number) => void;
  onRemoveDoc: (i: number) => void;
  onSend: () => void;
  isAwaiting: boolean;
  speech: {
    supported: boolean;
    listening: boolean;
    start: () => void;
    stop: () => void;
  };
  entitlements: ComposerEntitlements;
  groundedTitle: string | null;
  onClearGrounded: () => void;
  textbooks: { _id: string; title: string; contentType: string; grade: number }[];
  activeTextbookId: string | null;
  onPickTextbook: (book: { _id: string; title: string }) => void;
}) {
  const { t } = useTranslation("tutor");

  // Auto-grow: the textarea breathes with the question (200px ceiling on
  // desktop, ~5 phone lines on mobile so a long paste never swallows the
  // viewport).
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input, inputRef]);

  return (
    <div className="relative z-10 shrink-0 px-3.5 pt-1.5 sm:px-8 sm:pt-1">
      {/* Coordinated bottom dock — see the file header. sm:pb reserves the
          player BAR (not the full container) so Mixer/Sound Vault float over
          the canvas as transient overlays without shoving the composer. */}
      <div className="pb-[calc(0.625rem+max(1rem,env(safe-area-inset-bottom,0px))+var(--music-player-h,0px)+var(--kb-h,0px))] transition-[padding-bottom] duration-300 sm:pb-[calc(0.625rem+max(1rem,env(safe-area-inset-bottom,0px))+var(--music-player-bar-h,var(--music-player-h,0px))+var(--kb-h,0px))]">
        {/* Width parity with the conversation canvas. */}
        <div className="mx-auto w-full max-w-[calc(960px-1.75rem)] sm:max-w-[calc(960px-4rem)]">
          {/* Grounded context chip — "I'm not just talking to an AI, I'm studying THIS." */}
          <AnimatePresence>
            {groundedTitle && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.2 }}
                className="mb-2 flex"
              >
                <span className="flex max-w-[200px] items-center gap-1.5 truncate rounded-full border border-primary/30 bg-primary/10 py-1 pl-2.5 pr-1.5 text-[11px] font-medium text-primary sm:max-w-[260px]">
                  <BookOpen className="size-3 shrink-0" />
                  <span className="max-w-[180px] truncate sm:max-w-[240px]">{groundedTitle}</span>
                  <button
                    type="button"
                    aria-label="Stop grounding answers in this document"
                    onClick={onClearGrounded}
                    className="flex size-4 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-primary/20"
                  >
                    <X className="size-2.5" />
                  </button>
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Attachment previews */}
          {(images.length > 0 || docs.length > 0) && (
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {images.map((src, i) => (
                <div
                  key={`img-${i}`}
                  className="group relative size-14 overflow-hidden rounded-lg border border-primary/20"
                >
                  <img src={src} alt="Attachment preview" className="size-full object-cover" />
                  <button
                    type="button"
                    aria-label="Remove attachment"
                    onClick={() => onRemoveImage(i)}
                    className="absolute inset-0 flex cursor-pointer items-center justify-center bg-black/60 opacity-0 transition-opacity group-hover:opacity-100"
                  >
                    <X className="size-4 text-white" />
                  </button>
                </div>
              ))}
              {docs.map((doc, i) => (
                <div
                  key={`doc-${i}`}
                  className="group relative flex max-w-[220px] items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/10 px-2 py-1.5"
                >
                  <FileText className="size-3.5 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <p className="max-w-[150px] truncate text-[11px] font-semibold leading-tight text-foreground">
                      {doc.name}
                    </p>
                    <p className="type-mono text-[9px] leading-tight text-muted-foreground">
                      {formatBytes(doc.size)}
                      {doc.pages ? ` · ${doc.pages} pages` : ""}
                      {doc.scanned
                        ? " · scanned — attached as images"
                        : " · " + doc.chars.toLocaleString() + " chars read"}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${doc.name}`}
                    onClick={() => onRemoveDoc(i)}
                    className="ml-0.5 flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary/20 hover:text-foreground"
                  >
                    <X className="size-2.5" />
                  </button>
                </div>
              ))}
              <span className="type-mono text-[10px] text-muted-foreground">
                {images.length > 0 ? `${images.length}/3` : null}
                {images.length > 0 && docs.length > 0 ? " · " : null}
                {docs.length > 0 ? `${docs.length}/${MAX_DOCS_PER_MESSAGE}` : null}
                {" · "}
                {docs.length > 0
                  ? t("tutor:docAttachHint", { defaultValue: "your files are read and remembered" })
                  : t("tutor:attachHint", { defaultValue: "the AI will read your images" })}
              </span>
            </div>
          )}

          {/* The composer shell — one border, no card-in-card; two precision
              levels on ≥sm (input, then a hairline, then the tool row). */}
          <div
            className={cn(
              "rounded-2xl border border-border/80 bg-card/50 backdrop-blur-md transition-all duration-200",
              "focus-within:border-primary/45 focus-within:shadow-[0_0_0_1px_rgb(230_167_46/0.18),0_12px_40px_-16px_rgb(230_167_46/0.3)]",
            )}
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => onInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  onSend();
                }
              }}
              rows={1}
              enterKeyHint="send"
              placeholder={
                speech.listening
                  ? t("tutor:listening", { defaultValue: "Listening… speak now" })
                  : t("tutor:inputPlaceholder", {
                      defaultValue: "Ask Learnyx anything…",
                    })
              }
              disabled={isAwaiting}
              className={cn(
                "block max-h-[132px] w-full resize-none bg-transparent px-4 pt-3.5 text-[16px] leading-6 outline-none placeholder:text-muted-foreground/60 sm:max-h-[200px] sm:min-h-[56px] sm:px-5 sm:pt-4 sm:text-[15px] sm:leading-[1.65]",
                speech.listening && "placeholder:text-rose-300",
              )}
            />
            <div className="flex items-center gap-1 px-2.5 pb-2.5 pt-1.5 sm:gap-1.5 sm:border-t sm:border-border/50 sm:px-3 sm:pb-2.5 sm:pt-2">
              {/* Image + document upload — one picker, both paths. Documents
                  are text-extracted in the browser (lib/tutorFiles.ts). */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,.pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.json,.rtf"
                multiple
                className="hidden"
                onChange={(e) => onFilesPicked(e.target.files)}
              />
              <button
                type="button"
                onClick={onAttachClick}
                disabled={
                  isAwaiting ||
                  attaching ||
                  (images.length >= 3 && docs.length >= MAX_DOCS_PER_MESSAGE)
                }
                aria-label="Attach an image or document"
                title="Attach images, PDFs, DOCX, PPTX, XLSX or notes — the tutor reads them and remembers them"
                className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground/70 transition-colors hover:bg-primary/10 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                {attaching ? (
                  <motion.span
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    className="block size-3.5 rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground"
                  />
                ) : (
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                  </svg>
                )}
              </button>

              {/* Textbook grounding picker */}
              {textbooks.length > 0 && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label="Ground answers in a textbook"
                      title="Ground answers in one of your textbooks"
                      className={cn(
                        "flex size-8 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-primary/10 hover:text-foreground",
                        activeTextbookId ? "text-primary" : "text-muted-foreground/70",
                      )}
                    >
                      <BookOpen className="size-4" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" side="top" className="w-72 p-2">
                    <p className="px-1.5 pb-1.5 type-mono text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground/70">
                      {t("tutor:textbookTitle", { defaultValue: "Answer from your textbooks" })}
                    </p>
                    <div className="max-h-56 overflow-y-auto">
                      {textbooks.map((book) => (
                        <button
                          key={book._id}
                          type="button"
                          onClick={() => onPickTextbook(book)}
                          className={cn(
                            "flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-primary/10",
                            activeTextbookId === book._id && "bg-primary/10 text-primary",
                          )}
                        >
                          <BookOpen className="size-3.5 shrink-0 opacity-70" />
                          <span className="truncate font-medium">{book.title}</span>
                          <span className="ml-auto shrink-0 type-mono text-[9px] opacity-60">G{book.grade}</span>
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              )}

              {entitlements && !entitlements.premiumAccess && (
                <span
                  title={
                    entitlements.tutorRemainingToday > 0
                      ? `${entitlements.tutorRemainingToday} of ${entitlements.tutorDailyLimit} free messages left today`
                      : "Daily free messages used — they reset tomorrow"
                  }
                  className="ml-1 hidden shrink-0 rounded-lg border border-premium/30 bg-premium/10 px-2 py-1 font-mono text-[10px] text-premium sm:block"
                >
                  free · {entitlements.tutorRemainingToday}/{entitlements.tutorDailyLimit}
                </span>
              )}

              <span className="hidden flex-1 items-center gap-1.5 pl-2 type-mono text-[9.5px] text-muted-foreground/40 md:flex">
                <kbd className="rounded border border-foreground/10 px-1">Enter</kbd> send
                <kbd className="rounded border border-foreground/10 px-1">Shift+Enter</kbd> new line
              </span>
              <span className="flex-1 md:hidden" />

              {speech.supported && (
                <button
                  type="button"
                  onClick={() => (speech.listening ? speech.stop() : speech.start())}
                  disabled={isAwaiting}
                  aria-label={speech.listening ? "Stop voice input" : "Start voice input"}
                  title={
                    speech.listening
                      ? "Stop listening"
                      : "Speak your question — transcribed text appears in the input"
                  }
                  className={cn(
                    "flex size-8 cursor-pointer items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                    speech.listening
                      ? "bg-rose-500/15 text-rose-300"
                      : "text-muted-foreground/70 hover:bg-primary/10 hover:text-foreground",
                  )}
                >
                  {speech.listening ? (
                    <motion.span
                      animate={{ scale: [1, 1.15, 1] }}
                      transition={{ duration: 1, repeat: Infinity, ease: "easeInOut" }}
                      className="flex"
                    >
                      <MicOff className="size-4" />
                    </motion.span>
                  ) : (
                    <Mic className="size-4" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onSend}
                disabled={(!input.trim() && images.length === 0) || isAwaiting}
                aria-label="Send message"
                className="ml-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-primary font-semibold text-primary-foreground shadow-[0_6px_20px_-8px_rgb(230_167_46/0.8)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none"
              >
                {isAwaiting ? (
                  <motion.span
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    className="block size-4 rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground"
                  />
                ) : (
                  <ArrowUp className="size-4" />
                )}
              </button>
            </div>
          </div>
          <p className="mt-1.5 hidden text-center type-mono text-[9px] text-muted-foreground/35 sm:block">
            {t("tutor:composerFootnote", {
              defaultValue: "Learnyx tutors — it can still make mistakes. Check important facts.",
            })}
          </p>
        </div>
      </div>
    </div>
  );
}
