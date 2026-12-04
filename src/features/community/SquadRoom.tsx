// ═══════════════════════════════════════════════════════════════════════
// SquadRoom — /rooms/:roomId (Wave 4-a rebuild)
//
// The live study room, rebuilt from src/pages/Room.tsx (852 lines) as a
// MERIDIAN chrome around the SAME LiveKit engine. The wiring below is
// preserved VERBATIM from the old page — this is the hard contract:
//
//   QUERIES    rooms.getRoomById(skip) · rooms.getRoomMessages(skip)
//              rooms.getRoomSharedItems(skip)
//              content.getContent {searchQuery} · notes.list {}
//   ACTIONS    roomsActions.getJoinToken · roomsActions.endRoom
//   MUTATIONS  rooms.joinRoomPresence · rooms.leaveRoom
//              rooms.sendRoomMessage · rooms.shareItem
//
//   JOIN  — the token is minted SERVER-SIDE (roomsActions.getJoinToken,
//   after group membership + block checks) inside the same effect, gated on
//   `room.status === "active"` and never re-minted once a token exists.
//   LiveKitRoom renders ONLY with a real token (never pre-connects).
//   PERMISSIONS — the identical substring check on LiveKit errors routes
//   "permission" failures into the same device-error banner with the same
//   copy; ControlBar.onDeviceError mirrors it (mic/camera/screen-share).
//   LEAVE — leavePresence is called best-effort, joinedRef is cleared so
//   the unmount cleanup cannot double-fire, then navigate("/groups").
//   END-FOR-ALL — endRoom action, then the same toast + navigation.
//   The unmount cleanup (leavePresence when joinedRef && roomIdRef) is
//   byte-identical. No recording anywhere. No shell: this page OWNS the
//   viewport exactly like the old Room (it never mounts DashboardShell —
//   the /rooms/:roomId route renders bare under RequireAuth).
//
// SAFETY: report + block stay one tap away on every participant chip.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  ControlBar,
  LiveKitRoom,
  ParticipantTile,
  RoomAudioRenderer,
  useTracks,
} from "@livekit/components-react";
import { useAction, useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BookOpen,
  FileText,
  Loader2,
  MessageSquare,
  MicOff,
  Paperclip,
  PhoneOff,
  Share2,
  ShieldAlert,
  Square,
  Users,
  VideoOff,
} from "lucide-react";
import { Track } from "livekit-client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ReportBlockMenu } from "@/components/ReportBlockMenu";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useFriendlyError, errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function timeAgo(ms: number): string {
  const seconds = Math.max(1, Math.floor((Date.now() - ms) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export default function SquadRoom() {
  const friendlyError = useFriendlyError();
  const { t } = useTranslation(["groups"]);
  const { roomId: roomIdParam } = useParams<{ roomId: string }>();
  // In the real app the route is /rooms/:roomId and useParams carries the id.
  // The rebuild harness mounts every page on a splat route where named params
  // don't exist, so fall back to the pathname — the resolved value is
  // identical in both worlds (same mechanism as DigitalExamPlayer).
  const location = useLocation();
  const roomId =
    roomIdParam ?? location.pathname.match(/\/rooms\/([^/?]+)/)?.[1] ?? null;
  const navigate = useNavigate();
  const roomIdRef = useRef(roomId ?? null);
  roomIdRef.current = roomId ?? null;

  // ── Queries — same subscriptions, same skip gating ──
  const room = useQuery(
    api.rooms.getRoomById,
    roomId ? { roomId: roomId as Id<"studyRooms"> } : "skip",
  );
  const messages = useQuery(
    api.rooms.getRoomMessages,
    roomId ? { roomId: roomId as Id<"studyRooms"> } : "skip",
  );
  const sharedItems = useQuery(
    api.rooms.getRoomSharedItems,
    roomId ? { roomId: roomId as Id<"studyRooms"> } : "skip",
  );

  const getJoinToken = useAction(api.roomsActions.getJoinToken);
  const endRoom = useAction(api.roomsActions.endRoom);
  const joinPresence = useMutation(api.rooms.joinRoomPresence);
  const leavePresence = useMutation(api.rooms.leaveRoom);
  const sendMessage = useMutation(api.rooms.sendRoomMessage);
  const shareItem = useMutation(api.rooms.shareItem);

  // ── Connection state — identical to the old page ──
  const [token, setToken] = useState<string | null>(null);
  const [liveKitUrl, setLiveKitUrl] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [roomEndedByHost, setRoomEndedByHost] = useState(false);
  const [leftRoom, setLeftRoom] = useState(false);
  const [endedForEveryone, setEndedForEveryone] = useState(false);

  const [chatText, setChatText] = useState("");
  const [chatOpen, setChatOpen] = useState(true);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [shareDialog, setShareDialog] = useState<null | "content" | "note">(null);
  const [contentSearch, setContentSearch] = useState("");
  const [shareTarget, setShareTarget] = useState<{ itemType: "content" | "note"; itemId: string; title: string } | null>(null);
  const [confirmingEnd, setConfirmingEnd] = useState(false);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const [sending, setSending] = useState(false);
  const [ending, setEnding] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  const contentOptions = useQuery(
    api.content.getContent,
    { searchQuery: contentSearch.trim() || undefined },
  );
  const myNotes = useQuery(api.notes.list, {});

  const joinedRef = useRef(false);

  // ---- Join: mint token (server-side safety checks), mark presence ----
  // PRESERVED VERBATIM — same gate (active room + no token yet), same
  // cancellation, same presence ordering after the token lands.
  useEffect(() => {
    if (!room || room.status !== "active" || token) return;
    let cancelled = false;
    void (async () => {
      try {
        const { url, token: liveToken } = await getJoinToken({ roomId: room.roomId });
        if (cancelled) return;
        setLiveKitUrl(url);
        setToken(liveToken);
        joinedRef.current = true;
        await joinPresence({ roomId: room.roomId });
      } catch (error) {
        if (!cancelled) {
          setJoinError(friendlyError(error, t("groups:room.couldNotJoin", { defaultValue: "Could not join the room." })));
        }
      } finally {
        // The room query remains the source of truth for join readiness.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [room, token, getJoinToken, joinPresence, friendlyError, t]);

  // ---- Leave presence when the page unmounts (or room ends) ----
  // PRESERVED VERBATIM — joinedRef guards the double-fire; roomIdRef keeps
  // the id stable across renders.
  useEffect(() => {
    return () => {
      if (joinedRef.current && roomIdRef.current) {
        void leavePresence({ roomId: roomIdRef.current as Id<"studyRooms"> });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Room ended (host ended or provider auto-closed): stop showing video ----
  useEffect(() => {
    if (room && room.status === "ended") {
      setRoomEndedByHost(true);
    }
  }, [room]);

  // ---- Chat autoscroll ----
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages?.length]);

  const handleSend = async () => {
    const text = chatText.trim();
    if (!text || !roomId) return;
    setSending(true);
    try {
      await sendMessage({ roomId: roomId as Id<"studyRooms">, content: text });
      setChatText("");
    } catch (error) {
      toast.error(friendlyError(error, t("groups:room.sendFailed", { defaultValue: "Could not send the message." })));
    } finally {
      setSending(false);
    }
  };

  const handleShare = async () => {
    if (!shareTarget || !roomId) return;
    try {
      await shareItem({
        roomId: roomId as Id<"studyRooms">,
        itemType: shareTarget.itemType,
        itemId: shareTarget.itemId,
      });
      toast.success(t("groups:room.shared", { defaultValue: "Shared “{{title}}” with the room.", title: shareTarget.title }));
      setShareDialog(null);
      setShareTarget(null);
      setWorkspaceOpen(true);
    } catch (error) {
      toast.error(friendlyError(error, t("groups:room.shareFailed", { defaultValue: "Could not share that item." })));
    }
  };

  const handleLeave = async () => {
    if (roomId) {
      joinedRef.current = false;
      try {
        await leavePresence({ roomId: roomId as Id<"studyRooms"> });
      } catch {
        // best-effort — we're leaving the page anyway
      }
    }
    setLeftRoom(true);
    navigate("/groups");
  };

  const handleEndForEveryone = async () => {
    if (!roomId) return;
    setEnding(true);
    try {
      await endRoom({ roomId: roomId as Id<"studyRooms"> });
      joinedRef.current = false;
      setEndedForEveryone(true);
      toast.success(t("groups:room.endedToast", {
        defaultValue: "Room ended — everyone's video was disconnected.",
      }));
      navigate("/groups");
    } catch (error) {
      toast.error(friendlyError(error, t("groups:room.endFailed", { defaultValue: "Could not end the room." })));
    } finally {
      setEnding(false);
    }
  };

  const visibleSharedItems = useMemo(() => sharedItems ?? [], [sharedItems]);
  const visibleMessages = useMemo(() => messages ?? [], [messages]);

  if (!roomId) {
    return (
      <RoomBlankState
        icon={<ShieldAlert className="size-6" />}
        title={t("groups:room.notFound", { defaultValue: "Room not found" })}
        body={t("groups:room.invalidLink", { defaultValue: "This room link is invalid." })}
      />
    );
  }

  // ----- Loading -----
  if (!room) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="size-6 animate-spin text-amber-300" />
          <p className="font-mono text-xs uppercase tracking-[0.2em]">
            {t("groups:room.entering", { defaultValue: "Entering room…" })}
          </p>
        </div>
      </div>
    );
  }

  // ----- Ended -----
  if (room.status === "ended" || roomEndedByHost) {
    return (
      <RoomBlankState
        icon={<Square className="size-6 text-muted-foreground" />}
        title={
          roomEndedByHost
            ? t("groups:room.endedTitle", { defaultValue: "This room has ended" })
            : t("groups:room.closedTitle", { defaultValue: "Room closed" })
        }
        body={
          endedForEveryone
            ? t("groups:room.endedBody", {
                defaultValue: "You ended the room for everyone — video was disconnected.",
              })
            : t("groups:room.endedBodyHost", {
                defaultValue: "The host ended the session. Chat stays available for review in the group.",
              })
        }
        action={
          <Button className="cursor-pointer rounded-xl" onClick={() => navigate("/groups")}>
            <ArrowLeft className="size-4" /> {t("groups:room.backToGroups", { defaultValue: "Back to groups" })}
          </Button>
        }
      />
    );
  }

  // ----- Could not join (blocked / not member / not configured) -----
  if (joinError) {
    return (
      <RoomBlankState
        icon={<ShieldAlert className="size-6 text-destructive" />}
        title={t("groups:room.cantJoin", { defaultValue: "Can't join this room" })}
        body={joinError}
        action={
          <Button className="cursor-pointer rounded-xl" onClick={() => navigate("/groups")}>
            <ArrowLeft className="size-4" /> {t("groups:room.backToGroups", { defaultValue: "Back to groups" })}
          </Button>
        }
      />
    );
  }

  if (leftRoom) return null;

  // ----- Live room -----
  return (
    <div className="flex h-screen flex-col bg-background">
      {/* ── Top bar — MERIDIAN chrome (wraps to two rows on mobile) ── */}
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-white/[0.06] px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => void handleLeave()}
            className="interactive-press flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
            aria-label={t("groups:room.leaveAria", { defaultValue: "Leave room" })}
          >
            <ArrowLeft className="size-4" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate type-h3 tracking-tight">{room.name}</h1>
            <p className="flex items-center gap-1.5 truncate type-caption text-muted-foreground">
              <Users className="size-3" /> {room.groupName} · {room.participants.length}{" "}
              {t("groups:room.inRoom", { defaultValue: "in room" })}
              {room.iAmIn ? ` · ${t("groups:room.youreHere", { defaultValue: "you're here" })}` : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            aria-pressed={chatOpen}
            aria-label={t("groups:room.chat", { defaultValue: "Chat" })}
            className={cn(
              "interactive-press flex h-9 cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors",
              chatOpen
                ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                : "border-border text-muted-foreground hover:bg-white/5",
            )}
          >
            <MessageSquare className="size-3.5" />
            <span className="hidden sm:inline">{t("groups:room.chat", { defaultValue: "Chat" })}</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceOpen((v) => !v)}
            aria-pressed={workspaceOpen}
            aria-label={t("groups:room.workspace", { defaultValue: "Workspace" })}
            className={cn(
              "interactive-press flex h-9 cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors",
              workspaceOpen
                ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                : "border-border text-muted-foreground hover:bg-white/5",
            )}
          >
            <Share2 className="size-3.5" />
            <span className="hidden sm:inline">{t("groups:room.workspace", { defaultValue: "Workspace" })}</span>
          </button>
          {room.canEndRoom && (
            <Button
              variant="destructive"
              size="sm"
              className="cursor-pointer rounded-xl"
              onClick={() => setConfirmingEnd(true)}
              aria-label={t("groups:room.endForEveryone", { defaultValue: "End for everyone" })}
            >
              <Square className="size-3.5" />
              <span className="hidden sm:inline">
                {t("groups:room.endForEveryone", { defaultValue: "End for everyone" })}
              </span>
            </Button>
          )}
        </div>
      </header>

      {deviceError && (
        <div className="flex items-center gap-2 border-b border-amber-400/20 bg-amber-400/10 px-4 py-2 text-xs text-amber-200">
          <MicOff className="size-3.5 shrink-0" />
          <span>{deviceError}</span>
        </div>
      )}

      <div className="grid min-h-0 flex-1 gap-0 lg:grid-cols-[1fr_320px]">
        {/* ── Video stage ─────────────────────────────────────────────── */}
        <div className="flex min-h-0 flex-col">
          <div className="relative min-h-0 flex-1 overflow-hidden p-3">
            {!token ? (
              // Pre-connection lobby — the exact state the old page shows
              // while the server mints the join token. Never a blank crash.
              <div className="glass-soft flex h-full items-center justify-center rounded-2xl border border-white/[0.06]">
                <div className="flex flex-col items-center gap-3 text-muted-foreground">
                  <Loader2 className="size-6 animate-spin text-amber-300" />
                  <p className="font-mono text-xs uppercase tracking-[0.2em]">
                    {t("groups:room.connecting", { defaultValue: "Connecting…" })}
                  </p>
                  <p className="type-caption text-muted-foreground/70">
                    {t("groups:room.connectingHint", {
                      defaultValue: "Checking membership and preparing your camera.",
                    })}
                  </p>
                </div>
              </div>
            ) : (
              <LiveKitRoom
                token={token}
                serverUrl={liveKitUrl ?? undefined}
                connect={true}
                onError={(error) => {
                  if (error?.message?.toLowerCase().includes("permission")) {
                    setDeviceError(t("groups:room.permissionDenied", {
                      defaultValue:
                        "Camera or microphone permission was denied — allow access in your browser and try again.",
                    }));
                  } else {
                    setDeviceError(error?.message ?? t("groups:room.connectionProblem", { defaultValue: "Connection problem." }));
                  }
                }}
                className="h-full"
              >
                <RoomAudioRenderer />
                <LiveVideo />
              </LiveKitRoom>
            )}
          </div>

          {/* ── Control bar ───────────────────────────────────────────── */}
          <div className="flex items-center justify-center gap-3 border-t border-white/[0.06] px-4 py-3">
            {token ? (
              <>
                <ControlBar
                  variation="minimal"
                  controls={{ microphone: true, camera: true, screenShare: true, chat: false, leave: false, settings: false }}
                  onDeviceError={({ error }) => {
                    setDeviceError(
                      error?.message?.toLowerCase().includes("permission")
                        ? t("groups:room.permissionDenied", {
                            defaultValue:
                              "Camera or microphone permission was denied — allow access in your browser and try again.",
                          })
                        : error?.message ?? t("groups:room.deviceError", { defaultValue: "A media device error occurred." }),
                    );
                  }}
                  className="!bg-transparent !p-0 [&>button]:rounded-xl [&>button]:border [&>button]:border-white/10 [&>button]:bg-white/5 [&>button]:text-foreground [&>button]:hover:bg-white/10"
                />
                <Button
                  variant="outline"
                  className="cursor-pointer rounded-xl border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive"
                  onClick={() => setConfirmingLeave(true)}
                >
                  <PhoneOff className="size-4" /> {t("groups:room.leave", { defaultValue: "Leave" })}
                </Button>
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> {t("groups:room.joining", { defaultValue: "Joining…" })}
              </div>
            )}
          </div>
        </div>

        {/* ── Right panels — chat + shared workspace ──────────────────── */}
        <AnimatePresence>
          {(chatOpen || workspaceOpen) && (
            <motion.aside
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.2 }}
              className="flex min-h-0 flex-col border-l border-white/[0.06] bg-black/20"
            >
              {chatOpen && (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
                    <p className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.15em] text-muted-foreground">
                      <MessageSquare className="size-3.5 text-amber-300" />{" "}
                      {t("groups:room.roomChat", { defaultValue: "Room chat" })}
                    </p>
                    <button
                      type="button"
                      onClick={() => setChatOpen(false)}
                      className="cursor-pointer text-muted-foreground hover:text-foreground"
                      aria-label={t("groups:room.closeChatAria", { defaultValue: "Close chat" })}
                    >
                      ✕
                    </button>
                  </div>
                  <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3" data-scroll-contain>
                    {visibleMessages.length === 0 ? (
                      <p className="pt-10 text-center text-xs text-muted-foreground">
                        {t("groups:room.noMessages", {
                          defaultValue: "No messages yet — say hi and share what you're studying.",
                        })}
                      </p>
                    ) : (
                      visibleMessages.map((message: { _id: string; isMine: boolean; content: string; name: string; userId: string; createdAt: number }) => (
                        <div key={message._id} className={cn("flex flex-col", message.isMine ? "items-end" : "items-start")}>
                          <div
                            className={cn(
                              "max-w-[85%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed",
                              message.isMine
                                ? "rounded-br-sm bg-amber-400/20 text-foreground"
                                : "rounded-bl-sm border border-white/[0.06] bg-white/[0.04] text-foreground",
                            )}
                          >
                            {!message.isMine && (
                              <p className="mb-0.5 text-[10px] font-bold text-amber-300">{message.name}</p>
                            )}
                            <p className="whitespace-pre-wrap break-words">{message.content}</p>
                          </div>
                          <p className="mt-1 font-mono text-[9px] text-muted-foreground">
                            {message.isMine ? t("groups:room.you", { defaultValue: "you" }) : ""} · {timeAgo(message.createdAt)}
                          </p>
                        </div>
                      ))
                    )}
                    <div ref={chatBottomRef} />
                  </div>
                  <div className="flex gap-2 border-t border-white/[0.06] p-3">
                    <Input
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          void handleSend();
                        }
                      }}
                      placeholder={t("groups:room.messagePlaceholder", { defaultValue: "Message the room…" })}
                      className="h-9 rounded-xl bg-white/5 text-sm"
                    />
                    <Button
                      size="sm"
                      className="h-9 cursor-pointer rounded-xl px-3"
                      onClick={() => void handleSend()}
                      disabled={sending || !chatText.trim()}
                    >
                      {t("groups:room.send", { defaultValue: "Send" })}
                    </Button>
                  </div>
                </div>
              )}

              {workspaceOpen && (
                <div className="flex min-h-0 flex-1 flex-col border-t border-white/[0.06] lg:border-t-0">
                  <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
                    <p className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.15em] text-muted-foreground">
                      <Share2 className="size-3.5 text-amber-300" />{" "}
                      {t("groups:room.sharedWorkspace", { defaultValue: "Shared workspace" })}
                    </p>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setShareDialog("content")}
                        className="cursor-pointer rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
                        title={t("groups:room.shareContentTitle", { defaultValue: "Share a content item" })}
                      >
                        <BookOpen className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareDialog("note")}
                        className="cursor-pointer rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
                        title={t("groups:room.shareNoteTitle", { defaultValue: "Share one of your notes" })}
                      >
                        <FileText className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkspaceOpen(false)}
                        className="cursor-pointer p-1.5 text-muted-foreground hover:text-foreground"
                        aria-label={t("groups:room.closeWorkspaceAria", { defaultValue: "Close workspace" })}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3" data-scroll-contain>
                    {visibleSharedItems.length === 0 ? (
                      <p className="pt-10 text-center text-xs leading-5 text-muted-foreground">
                        {t("groups:room.nothingShared", { defaultValue: "Nothing shared yet." })}
                        <br />
                        {t("groups:room.nothingSharedHint", {
                          defaultValue:
                            "Link a textbook, past exam or note so the group can study the same page while talking.",
                        })}
                      </p>
                    ) : (
                      visibleSharedItems.map((item: { _id: string; title: string; itemType: string; sharedAt: number; contentType?: string; subjectName?: string | null; grade?: number; fileUrl?: string; content?: string }) => (
                        <div key={item._id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold">{item.title}</p>
                              <p className="mt-0.5 font-mono text-[9px] uppercase tracking-wide text-muted-foreground">
                                {item.itemType === "content"
                                  ? `${item.contentType ?? "content"} · ${item.subjectName ?? ""} · ${t("groups:room.grade", { defaultValue: "grade" })} ${item.grade ?? "—"}`
                                  : t("groups:room.yourNote", { defaultValue: "your note" })}
                              </p>
                            </div>
                            {item.itemType === "content" && item.fileUrl && (
                              <button
                                type="button"
                                onClick={() => navigate(`/read/${item._id}`)}
                                className="shrink-0 cursor-pointer rounded-lg border border-white/10 px-2 py-1 text-[10px] font-semibold text-primary transition-colors hover:bg-primary/10"
                              >
                                {t("groups:room.read", { defaultValue: "Read" })}
                              </button>
                            )}
                          </div>
                          {item.itemType === "note" && item.content && (
                            <p className="mt-2 line-clamp-4 whitespace-pre-wrap rounded-lg bg-white/[0.03] p-2 text-[11px] leading-relaxed text-muted-foreground">
                              {item.content}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* ── Participant strip overlay (bottom-left) ───────────────────── */}
      {room.participants.length > 0 && (
        <div className="pointer-events-none absolute bottom-4 left-4 z-10 flex max-w-[60vw] gap-2 overflow-x-auto rounded-2xl border border-white/[0.06] bg-black/50 p-2 backdrop-blur">
          {room.participants.map((participant) => (
            <div
              key={participant.userId}
              className="pointer-events-auto flex shrink-0 items-center gap-2 rounded-xl bg-white/5 py-1.5 pl-1.5 pr-1"
            >
              <div className="flex size-7 items-center justify-center rounded-lg bg-amber-400/15 font-mono text-[10px] font-extrabold text-amber-300">
                {initialsOf(participant.name)}
              </div>
              <div className="flex flex-col">
                <p className="max-w-[100px] truncate text-[10px] font-bold leading-tight">
                  {participant.name}
                  {participant.isMe ? ` (${t("groups:room.you", { defaultValue: "you" })})` : ""}
                </p>
                <p className="text-[8px] uppercase tracking-wide text-muted-foreground">
                  {participant.isCreator ? t("groups:room.host", { defaultValue: "host" }) : t("groups:room.member", { defaultValue: "member" })}
                </p>
              </div>
              <ReportBlockMenu
                targetUserId={participant.userId as Id<"users">}
                targetName={participant.name}
                roomId={room.roomId}
                compact
                disabled={participant.isMe}
              />
            </div>
          ))}
        </div>
      )}

      {/* ── End-for-everyone confirm ──────────────────────────────────── */}
      <Dialog open={confirmingEnd} onOpenChange={setConfirmingEnd}>
        <DialogContent className="glass-panel max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Square className="size-4 text-destructive" />{" "}
              {t("groups:room.endConfirmTitle", { defaultValue: "End room for everyone?" })}
            </DialogTitle>
            <DialogDescription>
              {t("groups:room.endConfirmBody", {
                defaultValue:
                  "This disconnects every participant's video and closes the room. Chat history stays saved for the group.",
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              className="cursor-pointer rounded-xl bg-white/5"
              onClick={() => setConfirmingEnd(false)}
            >
              {t("groups:board.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button
              variant="destructive"
              className="cursor-pointer rounded-xl"
              onClick={() => void handleEndForEveryone()}
              disabled={ending}
            >
              {ending
                ? t("groups:room.ending", { defaultValue: "Ending…" })
                : t("groups:room.endForEveryone", { defaultValue: "End for everyone" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Leave confirm ─────────────────────────────────────────────── */}
      <Dialog open={confirmingLeave} onOpenChange={setConfirmingLeave}>
        <DialogContent className="glass-panel max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PhoneOff className="size-4" /> {t("groups:room.leaveConfirmTitle", { defaultValue: "Leave the room?" })}
            </DialogTitle>
            <DialogDescription>
              {t("groups:room.leaveConfirmBody", {
                defaultValue: "You can rejoin from the group's room section while it's active.",
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              className="cursor-pointer rounded-xl bg-white/5"
              onClick={() => setConfirmingLeave(false)}
            >
              {t("groups:room.stay", { defaultValue: "Stay" })}
            </Button>
            <Button className="cursor-pointer rounded-xl" onClick={() => void handleLeave()}>
              {t("groups:room.leaveRoom", { defaultValue: "Leave room" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Share picker ──────────────────────────────────────────────── */}
      <Dialog open={shareDialog !== null} onOpenChange={(open) => !open && setShareDialog(null)}>
        <DialogContent className="glass-panel max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Paperclip className="size-4 text-amber-300" />
              {shareDialog === "content"
                ? t("groups:room.shareContentTitle", { defaultValue: "Share a content item" })
                : t("groups:room.shareNoteTitle", { defaultValue: "Share one of your notes" })}
            </DialogTitle>
            <DialogDescription>
              {t("groups:room.shareDialogBody", {
                defaultValue: "Everyone in the room will see it in the shared workspace.",
              })}
            </DialogDescription>
          </DialogHeader>
          {shareDialog === "content" ? (
            <div className="flex flex-col gap-3">
              <Input
                value={contentSearch}
                onChange={(e) => setContentSearch(e.target.value)}
                placeholder={t("groups:room.searchContent", { defaultValue: "Search textbooks, past exams, guides…" })}
                className="h-10 rounded-xl bg-white/5"
              />
              <div className="flex max-h-64 flex-col gap-1.5 overflow-y-auto" data-scroll-contain>
                {contentOptions === undefined ? (
                  <div className="h-24 animate-pulse rounded-xl bg-white/5" />
                ) : contentOptions.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    {t("groups:room.noContentMatches", { defaultValue: "No content matches." })}
                  </p>
                ) : (
                  contentOptions.slice(0, 30).map((item: { _id: string; title: string; contentType: string; subjectName?: string | null; grade?: number }) => (
                    <button
                      key={item._id}
                      type="button"
                      onClick={() =>
                        setShareTarget({ itemType: "content", itemId: item._id, title: item.title })
                      }
                      className={cn(
                        "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                        shareTarget?.itemId === item._id
                          ? "border-primary/40 bg-primary/10"
                          : "border-white/[0.06] bg-white/[0.02] hover:bg-white/5",
                      )}
                    >
                      <BookOpen className="size-4 shrink-0 text-amber-300" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{item.title}</p>
                        <p className="font-mono text-[9px] uppercase tracking-wide text-muted-foreground">
                          {item.subjectName} · {t("groups:room.grade", { defaultValue: "grade" })} {item.grade} · {item.contentType}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="flex max-h-64 flex-col gap-1.5 overflow-y-auto" data-scroll-contain>
              {myNotes === undefined ? (
                <div className="h-24 animate-pulse rounded-xl bg-white/5" />
              ) : myNotes.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {t("groups:room.noNotes", {
                    defaultValue: "You don't have any notes yet — create one on the Notes page.",
                  })}
                </p>
              ) : (
                myNotes.slice(0, 30).map((note: { _id: string; content: string; color: string; subjectName?: string }) => (
                  <button
                    key={note._id}
                    type="button"
                    onClick={() =>
                      setShareTarget({
                        itemType: "note",
                        itemId: note._id,
                        title: `${t("groups:room.note", { defaultValue: "Note" })} · ${note.subjectName}`,
                      })
                    }
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                      shareTarget?.itemId === note._id
                        ? "border-primary/40 bg-primary/10"
                        : "border-white/[0.06] bg-white/[0.02] hover:bg-white/5",
                    )}
                  >
                    <FileText className="size-4 shrink-0 text-amber-300" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {t("groups:room.note", { defaultValue: "Note" })} · {note.subjectName}
                      </p>
                      <p className="truncate font-mono text-[9px] uppercase tracking-wide text-muted-foreground">
                        {note.content.slice(0, 60)}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              className="cursor-pointer rounded-xl bg-white/5"
              onClick={() => {
                setShareDialog(null);
                setShareTarget(null);
              }}
            >
              {t("groups:board.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button
              className="cursor-pointer rounded-xl"
              onClick={() => void handleShare()}
              disabled={!shareTarget}
            >
              <Share2 className="size-4" /> {t("groups:room.share", { defaultValue: "Share" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Full-page quiet state (not found / ended / blocked). */
function RoomBlankState({
  icon,
  title,
  body,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="glass-panel flex max-w-md flex-col items-center rounded-2xl px-8 py-12 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-white/5">{icon}</div>
        <h1 className="mt-4 type-h3 tracking-tight">{title}</h1>
        <p className="mt-2 type-body leading-6 text-muted-foreground">{body}</p>
        {action && <div className="mt-6">{action}</div>}
      </div>
    </div>
  );
}

/** Video grid — rendered INSIDE LiveKitRoom so it has access to the room
 *  context (useTracks subscribes to the LiveKit connection).
 *  PRESERVED VERBATIM: same track sources, same placeholder behavior,
 *  same responsive grid breakpoints, same tile styling hooks. */
function LiveVideo() {
  const { t } = useTranslation(["groups"]);
  const tracks = useTracks([
    { source: Track.Source.Camera, withPlaceholder: true },
    { source: Track.Source.ScreenShare, withPlaceholder: false },
  ]);

  if (tracks.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        <div className="flex flex-col items-center gap-2">
          <VideoOff className="size-6" />
          <p className="font-mono text-xs uppercase tracking-[0.2em]">
            {t("groups:room.waitingParticipants", { defaultValue: "Waiting for participants…" })}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "grid h-full gap-2",
        tracks.length === 1
          ? "grid-cols-1"
          : tracks.length === 2
            ? "grid-cols-1 sm:grid-cols-2"
            : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
      )}
    >
      {tracks.map((track) => (
        <ParticipantTile
          key={`${track.participant.identity}-${track.source}`}
          trackRef={track}
          className="overflow-hidden rounded-2xl border border-white/[0.06] bg-black/40"
        />
      ))}
    </div>
  );
}
