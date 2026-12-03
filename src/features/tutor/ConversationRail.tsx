// ═══════════════════════════════════════════════════════════════════════
// TutorRoom — conversation directory (desktop rail + mobile drawer body)
//
// One component serves both surfaces (parameterized), exactly like the old
// room did: the desktop rail shows the study-context card; the phone
// drawer is a lean conversation list. Every row is a ≥44px touch target.
// Search turns the thread list into a knowledge archive — it matches
// message CONTENT, not just titles (ai.searchMessages, debounced upstream).
//
// Pure presentation: all data + handlers arrive via props.
// ═══════════════════════════════════════════════════════════════════════

import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import {
  Gauge,
  GraduationCap,
  MessageCircle,
  MessageSquarePlus,
  Search,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import {
  BUCKET_DEFAULTS,
  BUCKET_TKEYS,
  conversationBucket,
  getSubjectIcon,
  type ConversationRow as Conversation,
  type SearchResult,
} from "./tutorCore";

// ── Study context card — what Learnyx knows, at a glance ────────────────

export function StudyContextCard({
  displayName,
  grade,
  streamLabel,
  weakestName,
  readinessOverall,
  concise,
  onConciseChange,
}: {
  displayName: string | null;
  grade: number | null;
  streamLabel: string;
  weakestName: string | null;
  readinessOverall: number | null;
  concise: boolean;
  onConciseChange: (next: boolean) => void;
}) {
  const { t } = useTranslation("tutor");
  return (
    <div className="glass-soft rounded-xl p-3">
      <p className="type-mono text-[9px] font-bold uppercase tracking-[0.22em] text-muted-foreground/70">
        {t("tutor:studyContext", { defaultValue: "Your study context" })}
      </p>
      <ul className="mt-2 flex flex-col gap-1.5 type-body text-[11.5px] text-muted-foreground">
        <li className="flex items-center gap-2 truncate">
          <Sparkles className="size-3 shrink-0 text-primary/70" />
          <span className="truncate font-medium text-foreground">
            {displayName ?? t("tutor:memoryName", { defaultValue: "Your name" })}
          </span>
        </li>
        <li className="flex items-center gap-2">
          <GraduationCap className="size-3 shrink-0 text-primary/70" />
          {grade
            ? t("tutor:memoryGrade", { defaultValue: "Grade {{grade}}", grade })
            : t("tutor:memoryNoGrade", { defaultValue: "Grade not set" })}
          <span className="text-muted-foreground/40">·</span>
          <span className="truncate">{streamLabel}</span>
        </li>
        {weakestName && (
          <li className="flex items-center gap-2">
            <Target className="size-3 shrink-0 text-rose-300/80" />
            <span className="truncate">
              {t("tutor:memoryWeak", { defaultValue: "{{subject}} needs work", subject: weakestName })}
            </span>
          </li>
        )}
        {readinessOverall !== null && (
          <li className="flex items-center gap-2">
            <Gauge className="size-3 shrink-0 text-emerald-300/80" />
            {t("tutor:readinessLabel", { defaultValue: "{{pct}}% exam ready", pct: readinessOverall })}
          </li>
        )}
      </ul>
      <button
        type="button"
        onClick={() => onConciseChange(!concise)}
        className={cn(
          "mt-2.5 flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-[10px] font-semibold transition-colors interactive-press",
          concise
            ? "bg-primary/15 text-primary"
            : "bg-foreground/[0.05] text-muted-foreground hover:text-foreground",
        )}
      >
        {t("tutor:memoryConcise", { defaultValue: "Prefers concise" })}
        <span
          className={cn(
            "flex h-4 w-7 items-center rounded-full p-0.5 transition-colors",
            concise ? "bg-primary/70" : "bg-foreground/15",
          )}
        >
          <span
            className={cn(
              "size-3 rounded-full bg-background transition-transform",
              concise && "translate-x-3",
            )}
          />
        </span>
      </button>
    </div>
  );
}

// ── One conversation card — subject glyph · title · subject chip ·
// relative time. Hover reveals a two-step delete (arm → confirm) so
// threads never vanish by accident but never need a modal either. ────────

function ConversationCard({
  conversation,
  active,
  armed,
  onSelect,
  onArmDelete,
  onDelete,
}: {
  conversation: Conversation;
  active: boolean;
  armed: boolean;
  onSelect: () => void;
  onArmDelete: () => void;
  onDelete: () => void;
}) {
  const SubjectIcon = getSubjectIcon(conversation.subjectName);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -8, scale: 0.97 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "group/conv relative flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors",
        active ? "bg-primary/[0.1]" : "hover:bg-foreground/[0.045]",
      )}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
    >
      {active && (
        <span
          className="absolute inset-y-1.5 left-0 w-[2.5px] rounded-full bg-primary"
          aria-hidden="true"
        />
      )}
      <div
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors",
          active ? "bg-primary/15 text-primary" : "bg-foreground/[0.05] text-muted-foreground/60",
        )}
      >
        <SubjectIcon className="size-3.5" />
      </div>
      <div className="min-w-0 flex-1 leading-tight">
        <p className={cn("type-caption truncate font-semibold", active && "text-primary")}>
          {conversation.title ?? "Untitled chat"}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5">
          <span
            className={cn(
              "inline-flex min-w-0 items-center truncate rounded-full px-1.5 py-px type-mono text-[9px]",
              active
                ? "bg-primary/15 text-primary/90"
                : "bg-foreground/[0.05] text-muted-foreground/70",
            )}
          >
            {conversation.subjectName ?? "general"}
          </span>
          <span className="shrink-0 ml-auto type-mono text-[9px] text-muted-foreground/45">
            {relativeTime(conversation.updatedAt)}
          </span>
        </p>
      </div>
      <button
        type="button"
        aria-label={armed ? "Confirm delete" : "Delete conversation"}
        title={armed ? "Click again to delete" : "Delete"}
        onClick={(e) => {
          e.stopPropagation();
          if (armed) onDelete();
          else onArmDelete();
        }}
        onBlur={() => {
          if (armed) onArmDelete();
        }}
        className={cn(
          "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg opacity-0 transition-all group-hover/conv:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100",
          armed
            ? "bg-destructive/15 text-destructive opacity-100"
            : "text-muted-foreground/50 hover:bg-destructive/10 hover:text-destructive",
        )}
      >
        {armed ? (
          <span className="type-mono text-[8px] font-bold">SURE</span>
        ) : (
          <Trash2 className="size-3" />
        )}
      </button>
    </motion.div>
  );
}

// ── History search — matches inside message content, not just titles ────

function SearchPanel({
  query,
  onQueryChange,
  results,
  loading,
  onOpenResult,
}: {
  query: string;
  onQueryChange: (q: string) => void;
  results: SearchResult[] | undefined;
  loading: boolean;
  onOpenResult: (r: SearchResult) => void;
}) {
  const { t } = useTranslation("tutor");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => inputRef.current?.focus(), []);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground/60" />
        <Input
          ref={inputRef}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={t("tutor:searchPlaceholder", { defaultValue: "Search Tutor history…" })}
          className="h-9 rounded-xl bg-foreground/[0.05] pl-9 text-xs"
        />
      </div>
      <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5" data-scroll-contain>
        {query.trim().length < 2 ? (
          <p className="px-1 py-6 text-center type-mono text-[10px] leading-5 text-muted-foreground/50">
            {t("tutor:searchMinHint", {
              defaultValue:
                "Type at least two characters.\nEvery message you've had with the Tutor is searchable.",
            })}
          </p>
        ) : results === undefined || loading ? (
          <div className="flex justify-center py-6">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
              className="size-4 rounded-full border-2 border-primary/30 border-t-primary"
            />
          </div>
        ) : results.length === 0 ? (
          <p className="px-1 py-6 text-center type-mono text-[10px] text-muted-foreground/50">
            {t("tutor:searchEmpty", { defaultValue: "No matches in your history." })}
          </p>
        ) : (
          results.map((r) => {
            const SubjectIcon = getSubjectIcon(r.title.split(":")[0]);
            return (
              <button
                key={r.messageId}
                type="button"
                onClick={() => onOpenResult(r)}
                className="flex w-full cursor-pointer flex-col gap-1 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-foreground/[0.045]"
              >
                <span className="flex items-center gap-2 type-caption font-semibold text-foreground/90">
                  <SubjectIcon className="size-3 shrink-0 text-primary/70" />
                  <span className="truncate">{r.title}</span>
                  <span className="ml-auto shrink-0 type-mono text-[9px] font-normal text-muted-foreground/50">
                    {relativeTime(r.createdAt)}
                  </span>
                </span>
                <span className="line-clamp-2 text-[11px] leading-4 text-muted-foreground/75">
                  {r.snippet}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

// ── The directory body — shared by the desktop rail and the mobile
// drawer. `showContextCard` drops the context card on phones (the context
// lives in the header chip + the academic-context sheet there). ──────────

export function ConversationRail({
  conversations,
  selectedId,
  searchOpen,
  onToggleSearch,
  searchInput,
  onSearchInput,
  searchResults,
  searchLoading,
  armDeleteId,
  onArmDelete,
  onDelete,
  onSelect,
  onNewChat,
  sendDisabled,
  showContextCard,
  contextCard,
  headerExtra,
}: {
  conversations: Conversation[] | undefined;
  selectedId: string | null;
  searchOpen: boolean;
  onToggleSearch: () => void;
  searchInput: string;
  onSearchInput: (q: string) => void;
  searchResults: SearchResult[] | undefined;
  searchLoading: boolean;
  armDeleteId: string | null;
  onArmDelete: (id: string) => void;
  onDelete: (id: string) => void;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  /** Await/branch in flight — new chat is disabled mid-send (same as the old room). */
  sendDisabled: boolean;
  showContextCard: boolean;
  contextCard?: React.ReactNode;
  /** Desktop rail only — the collapse control. */
  headerExtra?: React.ReactNode;
}) {
  const { t } = useTranslation("tutor");

  const buckets: Record<string, Conversation[]> = {
    today: [],
    yesterday: [],
    week: [],
    earlier: [],
  };
  for (const conversation of conversations ?? []) {
    buckets[conversationBucket(conversation.updatedAt)].push(conversation);
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <Button
          className="h-9 flex-1 rounded-xl interactive-press"
          onClick={onNewChat}
          disabled={sendDisabled}
        >
          <MessageSquarePlus className="size-4" /> {t("tutor:newChat", { defaultValue: "New chat" })}
        </Button>
        <Button
          variant="outline"
          size="icon"
          className={cn(
            "size-9 shrink-0 rounded-xl bg-foreground/5 interactive-press",
            searchOpen && "border-primary/40 text-primary",
          )}
          onClick={onToggleSearch}
          aria-label={t("tutor:searchHistory", { defaultValue: "Search your Tutor history" })}
          title={t("tutor:searchHistory", { defaultValue: "Search your Tutor history" })}
        >
          <Search className="size-4" />
        </Button>
        {headerExtra}
      </div>

      {searchOpen ? (
        <SearchPanel
          query={searchInput}
          onQueryChange={onSearchInput}
          results={searchResults}
          loading={searchLoading}
          onOpenResult={(r) => onSelect(r.conversationId)}
        />
      ) : (
        <>
          {showContextCard && contextCard}

          <div className="flex items-center justify-between px-1 pt-1">
            <span className="type-caption font-bold uppercase tracking-[0.2em] text-muted-foreground/70">
              {t("tutor:conversations", { defaultValue: "conversations" })}
            </span>
            <span className="type-caption text-muted-foreground/50">
              {conversations?.length ?? "—"}
            </span>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pb-2 pr-0.5" data-scroll-contain>
            {conversations === undefined ? (
              <div className="flex justify-center py-6">
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
                  className="size-4 rounded-full border-2 border-primary/30 border-t-primary"
                />
              </div>
            ) : conversations.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-2 py-8 text-center">
                <div className="flex size-10 items-center justify-center rounded-xl bg-foreground/5">
                  <MessageCircle className="size-4 text-muted-foreground/40" />
                </div>
                <p className="type-mono text-[10px] leading-5 text-muted-foreground/50">
                  {t("tutor:sidebarEmptyTitle", { defaultValue: "No conversations yet." })}
                  <br />
                  {t("tutor:sidebarEmptyBody", { defaultValue: "Start a chat to begin." })}
                </p>
              </div>
            ) : (
              (["today", "yesterday", "week", "earlier"] as const).map((bucketKey) => {
                const items = buckets[bucketKey];
                if (!items || items.length === 0) return null;
                return (
                  <div key={bucketKey}>
                    <p className="px-1 pb-1 type-mono text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground/45">
                      {t(BUCKET_TKEYS[bucketKey], { defaultValue: BUCKET_DEFAULTS[bucketKey] })}
                    </p>
                    <div className="space-y-0.5">
                      <AnimatePresence mode="popLayout" initial={false}>
                        {items.map((conversation) => (
                          <ConversationCard
                            key={conversation._id}
                            conversation={conversation}
                            active={conversation._id === selectedId}
                            armed={armDeleteId === conversation._id}
                            onSelect={() => onSelect(conversation._id)}
                            onArmDelete={() => onArmDelete(conversation._id)}
                            onDelete={() => onDelete(conversation._id)}
                          />
                        ))}
                      </AnimatePresence>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </>
  );
}
