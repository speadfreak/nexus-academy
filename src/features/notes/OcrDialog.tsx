// OcrDialog — "Snap a photo": Tesseract.js OCR for handwritten notes.
// Identical flow to the old page: pick/capture a photo → recognize (dynamic
// import keeps tesseract.js out of the initial bundle; worker + language
// data load from CDN on first use) → review/edit the recognized text →
// "Load into note" (pre-fills the composer) or "Make flashcards" (bridges
// into the same composer; the flashcard flow itself stays on the Flashcards
// tab, exactly like the old page).
//
// OCR state lives inside this component so closing the dialog mid-flow
// behaves like the old page (state kept while the dialog stays mounted).

import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, Loader2, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

/** Old page rule: at least 20 chars before the flashcards bridge makes sense. */
const MIN_FLASHCARD_CHARS = 20;

export function OcrDialog({
  open,
  onOpenChange,
  onLoadIntoNote,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Receives the reviewed recognized text; the parent opens the composer. */
  onLoadIntoNote: (text: string) => void;
}) {
  const { t } = useTranslation("notes");
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [recognizing, setRecognizing] = useState(false);
  const [progress, setProgress] = useState(0);

  const reset = () => {
    setImage(null);
    setText("");
    setProgress(0);
  };

  const handleImagePick = async (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImage(reader.result as string);
    reader.readAsDataURL(file);
    setText("");
    setProgress(0);
    setRecognizing(true);
    try {
      const { default: Tesseract } = await import("tesseract.js");
      const result = await Tesseract.recognize(file, "eng", {
        logger: (m: { status: string; progress: number }) => {
          if (m.status === "recognizing text") {
            setProgress(Math.round(m.progress * 100));
          }
        },
      });
      const recognized = (result?.data?.text ?? "").trim();
      setText(recognized);
      if (!recognized) {
        toast.info(
          t("ocrNoneToast", {
            defaultValue: "Couldn't recognize any text — try a clearer photo or better lighting.",
          }),
        );
      } else {
        toast.success(
          t("ocrCharsToast", {
            defaultValue: "Recognized {{count}} characters — review and edit below.",
            count: recognized.length,
          }),
        );
      }
    } catch (error) {
      console.error("[Notes] OCR failed:", error);
      toast.error(
        t("ocrErrorToast", {
          defaultValue:
            "OCR failed — check your connection (the recognition engine loads from CDN on first use).",
        }),
      );
    } finally {
      setRecognizing(false);
    }
  };

  const handleLoadIntoNote = () => {
    if (!text.trim()) {
      toast.error(t("ocrNoTextToast", { defaultValue: "No recognized text to save." }));
      return;
    }
    onLoadIntoNote(text);
    reset();
    onOpenChange(false);
    toast.success(
      t("ocrLoadedToast", {
        defaultValue: "Recognized text loaded into a new note — pick a subject and save.",
      }),
    );
  };

  const handleToFlashcards = () => {
    if (!text.trim() || text.length < MIN_FLASHCARD_CHARS) {
      toast.error(
        t("ocrMinChars", {
          defaultValue: "Need at least 20 characters of recognized text to generate flashcards.",
        }),
      );
      return;
    }
    onLoadIntoNote(text);
    reset();
    onOpenChange(false);
    toast.success(
      t("ocrBridgedToast", {
        defaultValue:
          "Recognized text loaded into a new note — save it, then use the Flashcards tab to generate cards from it.",
      }),
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-panel max-w-lg rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Camera className="size-4 text-amber-300" aria-hidden />
            {t("ocrTitle", { defaultValue: "Snap handwritten notes" })}
          </DialogTitle>
          <DialogDescription>
            {t("ocrDescription", {
              defaultValue:
                "Take a photo of your handwritten notes (or upload one). The OCR engine recognizes the text — review and edit it below, then save as a note or generate flashcards from it.",
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          {/* capture="environment" opens the back camera on mobile; the file
              picker on desktop. Reset after pick so retakes work. */}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              void handleImagePick(file);
              e.target.value = "";
            }}
            className="hidden"
          />

          {!image ? (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="interactive-press group flex cursor-pointer flex-col items-center gap-3 rounded-2xl border border-dashed border-amber-400/30 bg-amber-400/[0.05] px-6 py-10 text-center transition-colors hover:border-amber-400/50 hover:bg-amber-400/[0.09]"
            >
              <div className="flex size-14 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300 shadow-[0_0_24px_-6px_rgb(230,167,46/0.5)]">
                <Camera className="size-6" aria-hidden />
              </div>
              <div>
                <p className="type-body font-bold">{t("ocrTakePhoto", { defaultValue: "Take or upload a photo" })}</p>
                <p className="type-caption mt-1 text-muted-foreground">
                  {t("ocrBestResults", {
                    defaultValue: "Best results: good lighting, focused, fill the frame with your handwriting.",
                  })}
                </p>
              </div>
            </button>
          ) : (
            <>
              {/* Image preview + retake */}
              <div className="relative overflow-hidden rounded-2xl border border-border bg-black/30">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image}
                  alt={t("ocrPreviewAlt", { defaultValue: "Handwritten notes preview" })}
                  className="max-h-60 w-full object-contain"
                />
                <button
                  type="button"
                  onClick={() => {
                    reset();
                    fileRef.current?.click();
                  }}
                  className="absolute right-2 top-2 flex items-center gap-1 rounded-lg border border-white/15 bg-black/70 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/90"
                >
                  <Camera className="size-3" aria-hidden /> {t("ocrRetake", { defaultValue: "Retake" })}
                </button>
              </div>

              {/* Recognizing progress */}
              <AnimatePresence>
                {recognizing && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.05] p-3"
                  >
                    <p className="type-caption flex items-center gap-2 font-semibold text-amber-300">
                      <Loader2 className="size-3.5 animate-spin" aria-hidden />{" "}
                      {t("ocrRecognizing", { defaultValue: "Recognizing text…" })}
                    </p>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-amber-400 transition-[width] duration-200"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <p className="type-mono text-[10px] text-muted-foreground">{progress}%</p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Recognized text — student reviews and edits */}
              {!recognizing && text && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    {t("ocrRecognized", {
                      defaultValue: "Recognized text ({{count}} chars) — review and edit",
                      count: text.length,
                    })}
                  </span>
                  <Textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    rows={6}
                    className="rounded-xl border-border bg-card"
                    placeholder={t("ocrPlaceholder", {
                      defaultValue: "Recognized text will appear here once OCR completes.",
                    })}
                  />
                  <p className="type-mono text-[10px] text-muted-foreground/70">
                    {t("ocrTip", { defaultValue: "Tip: OCR isn't perfect — fix any garbled words before saving." })}
                  </p>
                </div>
              )}

              {/* No text recognized state */}
              {!recognizing && image && !text && (
                <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.05] p-3">
                  <p className="type-caption text-rose-300">
                    {t("ocrNoText", {
                      defaultValue:
                        "Couldn't recognize any text from that photo. Try a clearer photo with better lighting, or type your note manually.",
                    })}
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            className="cursor-pointer rounded-xl border-border bg-card"
            onClick={() => onOpenChange(false)}
          >
            {t("cancel", { defaultValue: "Cancel" })}
          </Button>
          {text && !recognizing && (
            <>
              <Button
                variant="outline"
                className="cursor-pointer rounded-xl border-violet-400/25 bg-violet-400/10 text-violet-300 hover:bg-violet-400/20"
                onClick={handleToFlashcards}
              >
                <Sparkles className="size-3.5" aria-hidden /> {t("ocrMakeFlashcards", { defaultValue: "Make flashcards" })}
              </Button>
              <Button className="cursor-pointer rounded-xl interactive-press" onClick={handleLoadIntoNote}>
                <Plus className="size-3.5" aria-hidden /> {t("ocrLoadIntoNote", { defaultValue: "Load into note" })}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
