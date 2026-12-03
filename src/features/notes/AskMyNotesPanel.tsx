// AskMyNotesPanel — "Ask My Notes": the student asks a question, the
// ai.notes.askMyNotes action searches their own notes and answers from
// them (same args + result contract as the old page). The answer renders
// through AiText so math the student wrote comes back typeset.

import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AiText } from "@/components/math";

export function AskMyNotesPanel({
  askAction,
  subjectId,
}: {
  askAction: (args: { question: string; subjectId?: string }) => Promise<unknown>;
  /** Current subject filter ("" = all subjects) — passed through unchanged. */
  subjectId: string;
}) {
  const { t } = useTranslation("notes");
  const inputId = useId();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [relevantNotes, setRelevantNotes] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  const handleAsk = async () => {
    const q = question.trim();
    if (!q || loading) return;
    setLoading(true);
    setAnswer(null);
    setRelevantNotes(null);
    try {
      const result = (await askAction({
        question: q,
        subjectId: subjectId || undefined,
      })) as { answer: string; relevantNotes: number };
      setAnswer(result.answer);
      setRelevantNotes(result.relevantNotes);
    } catch {
      setAnswer(t("askError", { defaultValue: "Could not search your notes. Please try again." }));
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="glass-panel rounded-2xl border border-violet-400/20 p-4"
    >
      <p className="type-caption mb-2.5 font-bold uppercase tracking-[0.14em] text-violet-300">
        {t("askPanelTitle", { defaultValue: "Ask your notes" })}
      </p>
      <div className="flex gap-2">
        <input
          id={inputId}
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t("askPlaceholder", { defaultValue: "What did I write about photosynthesis?" })}
          aria-label={t("askPlaceholder", { defaultValue: "What did I write about photosynthesis?" })}
          className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
          onKeyDown={(e) => {
            if (e.key === "Enter" && question.trim()) void handleAsk();
          }}
        />
        <Button
          size="sm"
          className="h-10 rounded-xl bg-violet-500 text-white hover:bg-violet-600 interactive-press"
          disabled={!question.trim() || loading}
          onClick={() => void handleAsk()}
        >
          {loading ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Send className="size-4" aria-hidden />
          )}
          <span className="sr-only">{t("askSend", { defaultValue: "Ask" })}</span>
        </Button>
      </div>
      {answer && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-3 rounded-xl border border-violet-400/15 bg-violet-400/[0.05] p-3"
        >
          <AiText text={answer} className="text-sm leading-relaxed text-foreground/90" />
          {typeof relevantNotes === "number" ? (
            <p className="type-mono mt-2 text-[10px] text-muted-foreground/70">
              {t("askSearched", {
                defaultValue: "searched {{count}} notes",
                count: relevantNotes,
              })}
            </p>
          ) : null}
        </motion.div>
      )}
    </motion.div>
  );
}
