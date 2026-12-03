// ═══════════════════════════════════════════════════════════════════════
// SquadsHub — /groups (Wave 4-a rebuild)
//
// The Squads hub, rebuilt from src/pages/Groups.tsx (3176 lines) as a
// MERIDIAN screen with a NEW layout and the SAME backend contract, verified
// line-by-line against the old page and src/convex/{studyGroups,squads,
// rooms,roomsActions}.ts. Nothing invented, nothing dropped:
//
//   QUERIES    studyGroups.getMyGroups · studyGroups.getGroupMembers(skip)
//              subjects.getAll
//              squads.getSquadDashboard(skip) · getSquadLeaderboard(skip)
//              listSquadChallenges · getSquadWeaknessRadar
//              listSquadAIThreads · getSquadAIThread(skip)
//              getActiveSquadBattle · getLatestCompletedBattle
//              getSquadBoard · getSquadExamPrep
//              rooms.listActiveRoomsForGroup(skip)
//              groupChat.getMessages — inside the SHARED GroupChatPanel
//              (props unchanged: groupId · groupName · onStartRoom)
//   ACTIONS    roomsActions.createRoom · squads.askSquadAI
//              squads.createSquadQuizBattle · squads.generateSquadExamPrep
//   MUTATIONS  studyGroups.createGroup · joinGroup · leaveGroup
//              squads.ensureTodayMission (idempotent, same effect guard)
//              createSquadChallenge · bumpChallengeProgress
//              abandonSquadChallenge · joinSquadBattle · startSquadBattle
//              advanceSquadBattle · submitSquadBattleAnswer
//              upsertBoardSlot · setMemberRole · transferOwnership
//
// LAYOUT — PageHeader with squad/member/live count chips, the selected
// squad's HERO CARD (name · role badge · subject focus · streak · members
// · live rooms · challenges · avatar row · invite code · leave), a squad
// switcher rail, then the SAME 11 tabs as the old page (overview,
// leaderboard, challenges, radar, tutor/AI, battles, board, exam, members,
// rooms, chat) restyled on the ds primitives (SectionCard · StatCard ·
// ProgressBar · ChipToggle · EmptyState · SkeletonLine). Role-aware
// actions preserved exactly (owner/admin/mentor gates). Group chat is the
// untouched shared GroupChatPanel. All dialogs (create/join squad, start
// room, challenge, battle) keep the same fields, validations and toasts.
//
// PRIVACY — squad weakness radar shows COUNTS only, never per-member.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAction, useMutation, useQuery } from "convex/react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Brain,
  Calendar as CalendarIcon,
  CheckCircle2,
  CircleDot,
  Clock,
  Copy,
  Crown,
  Flame,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Medal,
  MonitorPlay,
  Pin,
  Plus,
  Radio,
  Shield,
  Sparkles,
  Sword,
  Target,
  Timer,
  Trophy,
  UserPlus,
  Users,
  Video,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ReportBlockMenu } from "@/components/ReportBlockMenu";
import { GroupChatPanel } from "@/components/GroupChatPanel";
import { DashboardShell } from "@/components/DashboardShell";
import i18nSingleton from "@/i18n";
import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  ChipToggle,
  EmptyState,
  PageHeader,
  ProgressBar,
  SectionCard,
  SkeletonLine,
  StatCard,
} from "@/components/ds/app";
import { useFriendlyError } from "@/lib/errors";
import { cn } from "@/lib/utils";

// ── Shared view types (mirror the backend returns as consumed) ──────────

type TabKey =
  | "overview"
  | "leaderboard"
  | "challenges"
  | "radar"
  | "tutor"
  | "battles"
  | "board"
  | "exam"
  | "members"
  | "rooms"
  | "chat";

type MetricKey = "xp" | "streak" | "recall" | "study_time" | "quiz_accuracy";

type SquadDashboard = {
  groupId: Id<"studyGroups">;
  groupName: string;
  subjectFocusName: string | null;
  memberCount: number;
  myRole: string;
  todayMission: { target: number; achieved: number; completed: boolean } | null;
  squadStreakDays: number;
  avgAccuracy: number;
  weekHours: number;
  weekXp: number;
  activeChallengesCount: number;
  liveBattleId: string | null;
  lobbyBattleId: string | null;
  membersRemaining: number;
  membersStudied: number;
  todaysTodo: { dueFlashcards: number; calendarEvents: number; calendarTitles: string[] };
  memberStatus: {
    userId: Id<"users">;
    name: string;
    role: string;
    studiedToday: boolean;
    xpThisWeek: number;
  }[];
};

type GroupMembersView = {
  members: {
    userId: Id<"users">;
    name: string;
    role: "owner" | "admin" | "mentor" | "member";
    joinedAt: number;
    isMe: boolean;
    isOwner: boolean;
  }[];
  myRole: "owner" | "admin" | "mentor" | "member";
};

type ActiveRoomRow = {
  roomId: Id<"studyRooms">;
  name: string;
  createdByName: string;
  participantCount: number;
  iAmIn: boolean;
};

// Exact old-page trick: derive battle row types from the query functions so
// the shape can never drift from the backend contract.
type ActiveBattleView = NonNullable<
  ReturnType<typeof useQuery<typeof api.squads.getActiveSquadBattle>>
>;
type CompletedBattleView = NonNullable<
  ReturnType<typeof useQuery<typeof api.squads.getLatestCompletedBattle>>
>;

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

// ═══════════════════════════════════════════════════════════════════════
// THE HUB
// ═══════════════════════════════════════════════════════════════════════

export default function SquadsHub() {
  const friendlyError = useFriendlyError();
  const { t } = useTranslation(["groups", "common"]);
  const navigate = useNavigate();

  // ── Data — identical subscription set to the old page ──
  const myGroups = useQuery(api.studyGroups.getMyGroups);
  const subjects = useQuery(api.subjects.getAll);
  const createGroup = useMutation(api.studyGroups.createGroup);
  const joinGroup = useMutation(api.studyGroups.joinGroup);
  const leaveGroup = useMutation(api.studyGroups.leaveGroup);
  const createRoom = useAction(api.roomsActions.createRoom);

  // ── State — identical to the old page ──
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [subjectFocus, setSubjectFocus] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [roomName, setRoomName] = useState("");
  const [roomDialogOpen, setRoomDialogOpen] = useState(false);
  const [startingRoom, setStartingRoom] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Keep the selected group in sync with the (possibly reloading) list.
  const selectedGroup = useMemo(
    () => myGroups?.find((g) => g.groupId === selectedId) ?? myGroups?.[0] ?? null,
    [myGroups, selectedId],
  );

  const dashboard = useQuery(
    api.squads.getSquadDashboard,
    selectedGroup ? { groupId: selectedGroup.groupId as Id<"studyGroups"> } : "skip",
  );
  const ensureMission = useMutation(api.squads.ensureTodayMission);

  // Idempotently ensure today's mission row exists when the dashboard opens.
  // Same guard as the old page — runs once the dashboard lands, only when
  // the row is missing, never while the query is still loading.
  useEffect(() => {
    if (selectedGroup && dashboard === undefined) return;
    if (selectedGroup && dashboard?.todayMission === null) {
      void ensureMission({ groupId: selectedGroup.groupId as Id<"studyGroups"> });
    }
  }, [selectedGroup, dashboard, ensureMission]);

  const activeRooms = useQuery(
    api.rooms.listActiveRoomsForGroup,
    selectedGroup ? { groupId: selectedGroup.groupId as Id<"studyGroups"> } : "skip",
  );
  const members = useQuery(
    api.studyGroups.getGroupMembers,
    selectedGroup ? { groupId: selectedGroup.groupId as Id<"studyGroups"> } : "skip",
  );

  // ── Handlers — same calls, same args, same toasts ──

  const handleStartRoom = async () => {
    if (!selectedGroup) return;
    const name = roomName.trim() || `${selectedGroup.name} study session`;
    setStartingRoom(true);
    try {
      const result = await createRoom({
        groupId: selectedGroup.groupId as Id<"studyGroups">,
        name,
      });
      setRoomDialogOpen(false);
      setRoomName("");
      navigate(`/rooms/${result.roomId}`);
    } catch (error) {
      toast.error(friendlyError(error, t("groups:errors.startRoom", { defaultValue: "Could not start the room." })));
    } finally {
      setStartingRoom(false);
    }
  };

  const handleCreate = async () => {
    const name = groupName.trim();
    if (!name) {
      toast.error(t("groups:errors.squadName", { defaultValue: "Give your squad a name." }));
      return;
    }
    try {
      const result = await createGroup({
        name,
        subjectFocus: (subjectFocus || undefined) as Id<"subjects"> | undefined,
      });
      toast.success(
        t("groups:errors.squadCreated", {
          defaultValue: "Squad created — share the code {{code}} with friends.",
          code: result.inviteCode,
        }),
      );
      setCreateOpen(false);
      setGroupName("");
      setSubjectFocus("");
      setSelectedId(result.groupId as string);
    } catch (error) {
      toast.error(friendlyError(error, t("groups:errors.createFailed", { defaultValue: "Could not create the squad." })));
    }
  };

  const handleJoin = async () => {
    const code = inviteCode.trim().toUpperCase();
    if (!code) {
      toast.error(t("groups:errors.enterCode", { defaultValue: "Enter the invite code from your friend." }));
      return;
    }
    try {
      const result = await joinGroup({ inviteCode: code });
      toast.success(t("groups:errors.joined", { defaultValue: "You joined “{{name}}”.", name: result.name }));
      setJoinOpen(false);
      setInviteCode("");
      setSelectedId(result.groupId as string);
    } catch (error) {
      toast.error(friendlyError(error, t("groups:errors.joinFailed", { defaultValue: "Could not join that squad." })));
    }
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.success(t("groups:errors.codeCopied", { defaultValue: "Invite code copied." }));
      setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      toast.error(t("groups:errors.copyFailed", { defaultValue: "Could not copy — select the code and copy manually." }));
    }
  };

  const handleLeave = async (groupId: string, name: string) => {
    try {
      await leaveGroup({ groupId: groupId as Id<"studyGroups"> });
      toast.success(t("groups:errors.left", { defaultValue: "You left “{{name}}”.", name }));
      setSelectedId(null);
    } catch (error) {
      toast.error(friendlyError(error, t("groups:errors.leaveFailed", { defaultValue: "Could not leave the squad." })));
    }
  };

  const totalMembers = myGroups?.reduce((sum, g) => sum + g.memberCount, 0) ?? 0;
  const liveCount = activeRooms?.length ?? 0;
  const groupsCount = myGroups?.length ?? 0;
  const selectedMembersPreview = members?.members.slice(0, 5) ?? [];

  return (
    <DashboardShell>
      <div className="flex flex-col gap-6 sm:gap-8">
        {/* ── Page opener — editorial MERIDIAN rhythm ─────────────────── */}
        <PageHeader
          eyebrow={t("groups:eyebrow", { defaultValue: "study groups" })}
          eyebrowIcon={Users}
          title={t("groups:title", { defaultValue: "Squads" })}
          lede={t("groups:subtitle", {
            defaultValue:
              "Private crews of classmates on a shared academic mission. Studying together actually helps everyone study better — squad challenges, AI tutor, quiz battles, shared weakness radar.",
          })}
          actions={
            <>
              <Button
                className="interactive-press cursor-pointer rounded-xl"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="size-4" /> {t("groups:createGroup", { defaultValue: "Create squad" })}
              </Button>
              <Button
                variant="outline"
                className="interactive-press cursor-pointer rounded-xl bg-white/5"
                onClick={() => setJoinOpen(true)}
              >
                <UserPlus className="size-4" /> {t("groups:joinGroup", { defaultValue: "Join with code" })}
              </Button>
            </>
          }
        />

        {/* Count chips — honest totals across every squad */}
        <RevealRow>
          <ChipStat
            icon={<Users className="size-3" />}
            value={groupsCount}
            label={t("groups:hub.chipSquads", { defaultValue: "squad" })}
            suffix={groupsCount === 1 ? "" : "s"}
          />
          <ChipStat
            icon={<Users className="size-3" />}
            value={totalMembers}
            label={t("groups:hub.chipMembers", { defaultValue: "member" })}
            suffix={totalMembers === 1 ? "" : "s"}
          />
          {selectedGroup && liveCount > 0 && (
            <ChipStat
              live
              icon={null}
              value={liveCount}
              label={t("groups:hub.chipLive", { defaultValue: "live" })}
              suffix=""
            />
          )}
        </RevealRow>

        {/* ── Empty state — no squads yet ─────────────────────────────── */}
        {myGroups !== undefined && myGroups.length === 0 && (
          <EmptyGroupsState onCreate={() => setCreateOpen(true)} onJoin={() => setJoinOpen(true)} />
        )}

        {/* ── Squad hub — only when there's at least one group ────────── */}
        {myGroups !== undefined && myGroups.length > 0 && (
          <>
            {/* Squad switcher rail */}
            <div className="flex flex-col gap-2">
              <p className="px-1 type-mono text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground/70">
                {t("groups:hub.yourSquads", { defaultValue: "your squads" })}
              </p>
              <div
                className="flex gap-2 overflow-x-auto pb-1"
                style={{ scrollbarWidth: "none" }}
              >
                {myGroups === undefined ? (
                  <>
                    <SkeletonLine className="h-14 w-44 shrink-0" />
                    <SkeletonLine className="h-14 w-44 shrink-0" />
                  </>
                ) : (
                  myGroups.map((group) => {
                    const active = selectedGroup?.groupId === group.groupId;
                    return (
                      <motion.button
                        key={group.groupId}
                        type="button"
                        onClick={() => setSelectedId(group.groupId as string)}
                        whileHover={{ scale: 1.01, y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        aria-pressed={active}
                        className={cn(
                          "interactive-press relative flex w-52 shrink-0 cursor-pointer flex-col gap-1 rounded-2xl border px-3.5 py-3 text-left transition-colors",
                          active
                            ? "border-primary/40 bg-primary/10 shadow-[0_0_24px_-8px_var(--primary)]"
                            : "border-border bg-card hover:bg-white/[0.04]",
                        )}
                      >
                        {active && (
                          <span
                            className="absolute left-0 top-1/2 hidden h-2/3 -translate-y-1/2 rounded-r-full bg-primary lg:block"
                            style={{ width: 3 }}
                          />
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate type-h3">{group.name}</p>
                          {group.role === "owner" && (
                            <Crown className="size-3.5 shrink-0 text-amber-300" />
                          )}
                        </div>
                        <p className="type-caption text-muted-foreground">
                          {group.subjectFocusName ?? t("groups:hub.allSubjects", { defaultValue: "All subjects" })} ·{" "}
                          {group.memberCount} {t("groups:hub.chipMembers", { defaultValue: "member" })}
                          {group.memberCount === 1 ? "" : "s"}
                        </p>
                      </motion.button>
                    );
                  })
                )}
              </div>
            </div>

            {/* ── HERO CARD — the selected squad ──────────────────────── */}
            {selectedGroup && (
              <SquadHeroCard
                group={selectedGroup}
                liveCount={liveCount}
                dashboard={dashboard}
                members={members}
                membersPreview={selectedMembersPreview}
                copiedCode={copiedCode}
                onCopy={() => void handleCopy(selectedGroup.inviteCode)}
                onLeave={() => void handleLeave(selectedGroup.groupId as string, selectedGroup.name)}
              />
            )}

            {/* ── Tabbed squad areas ──────────────────────────────────── */}
            <div className="flex min-w-0 flex-col">
              {selectedGroup && (
                <Tabs
                  value={activeTab}
                  onValueChange={(v) => setActiveTab(v as TabKey)}
                  className="w-full"
                >
                  <SquadTabBar
                    activeTab={activeTab}
                    onTabChange={(v) => setActiveTab(v)}
                    hasLiveBattle={!!dashboard?.liveBattleId || !!dashboard?.lobbyBattleId}
                  />

                  <TabsContent value="overview" className="mt-5 focus-visible:outline-none">
                    <SquadOverview dashboard={dashboard} />
                  </TabsContent>
                  <TabsContent value="leaderboard" className="mt-5 focus-visible:outline-none">
                    <SquadLeaderboard groupId={selectedGroup.groupId as Id<"studyGroups">} />
                  </TabsContent>
                  <TabsContent value="challenges" className="mt-5 focus-visible:outline-none">
                    <SquadChallenges
                      groupId={selectedGroup.groupId as Id<"studyGroups">}
                      subjects={subjects ?? []}
                      myRole={selectedGroup.role}
                    />
                  </TabsContent>
                  <TabsContent value="radar" className="mt-5 focus-visible:outline-none">
                    <SquadRadar groupId={selectedGroup.groupId as Id<"studyGroups">} />
                  </TabsContent>
                  <TabsContent value="tutor" className="mt-5 focus-visible:outline-none">
                    <SquadTutor
                      groupId={selectedGroup.groupId as Id<"studyGroups">}
                      subjects={subjects ?? []}
                    />
                  </TabsContent>
                  <TabsContent value="battles" className="mt-5 focus-visible:outline-none">
                    <SquadBattles
                      groupId={selectedGroup.groupId as Id<"studyGroups">}
                      subjects={subjects ?? []}
                      myRole={selectedGroup.role}
                    />
                  </TabsContent>
                  <TabsContent value="board" className="mt-5 focus-visible:outline-none">
                    <SquadBoard groupId={selectedGroup.groupId as Id<"studyGroups">} myRole={selectedGroup.role} />
                  </TabsContent>
                  <TabsContent value="exam" className="mt-5 focus-visible:outline-none">
                    <SquadExamPrep groupId={selectedGroup.groupId as Id<"studyGroups">} myRole={selectedGroup.role} />
                  </TabsContent>
                  <TabsContent value="members" className="mt-5 focus-visible:outline-none">
                    <SquadMembers
                      groupId={selectedGroup.groupId as Id<"studyGroups">}
                      members={members}
                      myRole={selectedGroup.role}
                    />
                  </TabsContent>
                  <TabsContent value="rooms" className="mt-5 focus-visible:outline-none">
                    <SquadRooms
                      activeRooms={activeRooms}
                      liveCount={liveCount}
                      onStartRoom={() => setRoomDialogOpen(true)}
                      startingRoom={startingRoom}
                      navigate={navigate}
                    />
                  </TabsContent>
                  <TabsContent value="chat" className="mt-5 focus-visible:outline-none">
                    <motion.div
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.45, ease: "easeOut" }}
                    >
                      {/* Shared panel — SAME props as the old page */}
                      <GroupChatPanel
                        groupId={selectedGroup.groupId as Id<"studyGroups">}
                        groupName={selectedGroup.name}
                        onStartRoom={() => setRoomDialogOpen(true)}
                      />
                    </motion.div>
                  </TabsContent>
                </Tabs>
              )}
            </div>
          </>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════
          DIALOGS — same fields, same validations, same toasts
         ═══════════════════════════════════════════════════════════════ */}
      <Dialog open={roomDialogOpen} onOpenChange={setRoomDialogOpen}>
        <DialogContent className="glass-panel max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Video className="size-4 text-amber-300" />{" "}
              {t("groups:hub.startRoomTitle", { defaultValue: "Start a study room" })}
            </DialogTitle>
            <DialogDescription>
              {t("groups:hub.startRoomDesc", {
                defaultValue:
                  "Group members get a notification with a link to join. Rooms are private to {{name}} — nothing is public.",
                name: selectedGroup?.name ?? t("groups:hub.thisSquad", { defaultValue: "this squad" }),
              })}
            </DialogDescription>
          </DialogHeader>
          <Input
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            placeholder={`${selectedGroup?.name ?? t("groups:hub.squadFallback", { defaultValue: "Squad" })} study session`}
            maxLength={60}
            className="h-11 rounded-xl bg-white/5"
          />
          <DialogFooter>
            <Button
              variant="outline"
              className="cursor-pointer rounded-xl bg-white/5"
              onClick={() => setRoomDialogOpen(false)}
            >
              {t("groups:board.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button
              className="cursor-pointer rounded-xl"
              onClick={() => void handleStartRoom()}
              disabled={startingRoom}
            >
              {startingRoom
                ? t("groups:hub.starting", { defaultValue: "Starting…" })
                : t("groups:hub.startRoom", { defaultValue: "Start room" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="glass-panel max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-amber-300" />{" "}
              {t("groups:hub.createTitle", { defaultValue: "Create a squad" })}
            </DialogTitle>
            <DialogDescription>
              {t("groups:hub.createDesc", {
                defaultValue:
                  "Share the invite code with classmates — squads stay private and capped.",
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground">
                {t("groups:hub.squadName", { defaultValue: "Squad name" })}
              </span>
              <Input
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder={t("groups:hub.squadNamePlaceholder", { defaultValue: "e.g. Grade 12 Physics Crew" })}
                className="h-10 rounded-xl bg-white/5"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground">
                {t("groups:hub.subjectFocus", { defaultValue: "Subject focus (optional)" })}
              </span>
              <Select value={subjectFocus} onValueChange={(v) => setSubjectFocus(v === "all" ? "" : v)}>
                <SelectTrigger className="h-10 rounded-xl bg-white/5">
                  <SelectValue placeholder={t("groups:hub.allSubjects", { defaultValue: "All subjects" })} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("groups:hub.allSubjects", { defaultValue: "All subjects" })}</SelectItem>
                  {subjects?.map((subject) => (
                    <SelectItem key={subject._id} value={subject._id}>
                      {subject.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="cursor-pointer rounded-xl bg-white/5"
              onClick={() => setCreateOpen(false)}
            >
              {t("groups:board.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button className="cursor-pointer rounded-xl" onClick={() => void handleCreate()}>
              <Plus className="size-4" /> {t("groups:createGroup", { defaultValue: "Create squad" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={joinOpen} onOpenChange={setJoinOpen}>
        <DialogContent className="glass-panel max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="size-4 text-amber-300" />{" "}
              {t("groups:hub.joinTitle", { defaultValue: "Join a squad" })}
            </DialogTitle>
            <DialogDescription>
              {t("groups:hub.joinDesc", {
                defaultValue: "Enter the 6-character invite code a friend shared with you.",
              })}
            </DialogDescription>
          </DialogHeader>
          <Input
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            placeholder="ABC123"
            maxLength={6}
            className="h-11 rounded-xl bg-white/5 font-mono text-lg font-bold tracking-[0.3em]"
          />
          <DialogFooter>
            <Button
              variant="outline"
              className="cursor-pointer rounded-xl bg-white/5"
              onClick={() => setJoinOpen(false)}
            >
              {t("groups:board.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button className="cursor-pointer rounded-xl" onClick={() => void handleJoin()}>
              {t("groups:hub.joinSquad", { defaultValue: "Join squad" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// HERO + CHROME PIECES
// ═══════════════════════════════════════════════════════════════════════

/** Small reveal wrapper for the count-chip row. */
function RevealRow({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-wrap items-center gap-2"
    >
      {children}
    </motion.div>
  );
}

function ChipStat({
  icon,
  value,
  label,
  suffix,
  live = false,
}: {
  icon: ReactNode;
  value: number;
  label: string;
  suffix: string;
  live?: boolean;
}) {
  return (
    <span
      className={cn(
        "glass-chip inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold",
        live ? "border-emerald-400/20 bg-emerald-500/10 text-emerald-400" : "text-foreground",
      )}
    >
      {live ? (
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
        </span>
      ) : (
        icon
      )}
      {value} {label}
      {suffix}
    </span>
  );
}

/**
 * RoleBadge — color-coded role chip (hierarchy at a glance):
 *   owner → amber/gold (crown) · admin → teal (shield)
 *   mentor → plum (graduation) · member → slate (default)
 */
function RoleBadge({ role, compact = false }: { role: string; compact?: boolean }) {
  const meta: Record<string, { icon: ReactNode; className: string; label: string }> = {
    owner: {
      icon: <Crown className="size-2.5" />,
      className: "border-amber-400/30 bg-amber-400/10 text-amber-300",
      label: tOf("groups:roles.owner", "Owner"),
    },
    admin: {
      icon: <Shield className="size-2.5" />,
      className: "border-teal-400/30 bg-teal-400/10 text-teal-300",
      label: tOf("groups:roles.admin", "Admin"),
    },
    mentor: {
      icon: <GraduationCap className="size-2.5" />,
      className: "border-violet-400/30 bg-violet-400/10 text-violet-300",
      label: tOf("groups:roles.mentor", "Mentor"),
    },
    member: {
      icon: <Users className="size-2.5" />,
      className: "border-border bg-white/5 text-muted-foreground",
      label: tOf("groups:roles.member", "Member"),
    },
  };
  const m = meta[role] ?? meta.member;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider",
        m.className,
      )}
    >
      {!compact && m.icon}
      {m.label}
    </span>
  );
}

// RoleBadge is a pure function outside React context — resolve labels via
// the i18n singleton instead of the hook (same strings, same defaults).
function tOf(key: string, defaultValue: string): string {
  return i18nSingleton.t(key, { defaultValue });
}

/**
 * SquadHeroCard — the signature band. Squad identity (name, role badge,
 * subject focus), the honest stat row (members · streak · live rooms ·
 * challenges), the member avatar row, the invite code and the leave action.
 * Streak/dashboard numbers are skeleton-honest while the dashboard query
 * loads.
 */
function SquadHeroCard({
  group,
  liveCount,
  dashboard,
  members,
  membersPreview,
  copiedCode,
  onCopy,
  onLeave,
}: {
  group: {
    groupId: string;
    name: string;
    inviteCode: string;
    subjectFocusName: string | null;
    memberCount: number;
    role: string;
  };
  liveCount: number;
  dashboard: SquadDashboard | undefined | null;
  members: GroupMembersView | undefined | null;
  membersPreview: GroupMembersView["members"];
  copiedCode: string | null;
  onCopy: () => void;
  onLeave: () => void;
}) {
  const { t } = useTranslation(["groups"]);
  return (
    <motion.section
      key={group.groupId}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="glass-panel relative overflow-hidden rounded-3xl"
      aria-label={group.name}
    >
      {/* decorative — painted once, pointer-events none */}
      <div className="pointer-events-none absolute -right-14 -top-16 size-56 rounded-full bg-amber-400/10 blur-[70px]" />
      <div className="pointer-events-none absolute -bottom-16 -left-10 size-44 rounded-full bg-amber-400/[0.05] blur-[60px]" />

      <div className="relative p-5 sm:p-7">
        {/* Identity header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative flex size-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400/20 to-amber-500/5 text-amber-300 shadow-[0_0_20px_-6px_rgb(251,191,36/0.5)]">
              <Users className="size-6" />
              {liveCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex size-3">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex size-3 rounded-full border-2 border-background bg-emerald-400" />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="hero-display text-2xl sm:text-3xl">{group.name}</h2>
                <RoleBadge role={group.role} />
              </div>
              <p className="mt-1 flex items-center gap-1.5 type-caption text-muted-foreground">
                <BookOpen className="size-3" />
                {group.subjectFocusName ?? t("groups:hub.allSubjects", { defaultValue: "All subjects" })}
              </p>
            </div>
          </div>

          {/* Invite code — share pill */}
          <div className="flex flex-col gap-1">
            <p className="type-mono text-[9px] uppercase tracking-wider text-muted-foreground/70">
              {t("groups:hub.inviteHint", { defaultValue: "invite code · share with friends" })}
            </p>
            <button
              type="button"
              onClick={onCopy}
              title={t("groups:hub.copyCode", { defaultValue: "Copy invite code" })}
              className="interactive-press flex items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-primary/[0.08] px-4 py-2.5 transition-colors hover:bg-primary/[0.12]"
            >
              <span className="font-mono text-base font-extrabold tracking-[0.25em] text-primary">
                {group.inviteCode}
              </span>
              <span className="flex items-center gap-1.5 rounded-lg bg-primary/15 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-primary">
                {copiedCode === group.inviteCode ? (
                  <>
                    <Sparkles className="size-3" /> {t("groups:hub.copied", { defaultValue: "Copied" })}
                  </>
                ) : (
                  <>
                    <Copy className="size-3" /> {t("groups:hub.copy", { defaultValue: "Copy" })}
                  </>
                )}
              </span>
            </button>
          </div>
        </div>

        {/* Stat row — members · streak · live rooms · challenges */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard
            icon={Users}
            tone="gold"
            label={t("groups:hub.statMembers", { defaultValue: "members" })}
            value={group.memberCount}
          />
          <StatCard
            icon={Flame}
            tone="terracotta"
            label={t("groups:hub.statStreak", { defaultValue: "squad streak" })}
            value={
              dashboard === undefined ? (
                <SkeletonLine className="h-7 w-14" />
              ) : dashboard ? (
                <>
                  {dashboard.squadStreakDays}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    {t("groups:hub.days", { defaultValue: "days" })}
                  </span>
                </>
              ) : (
                "—"
              )
            }
          />
          <StatCard
            icon={MonitorPlay}
            tone="forest"
            label={t("groups:hub.statLive", { defaultValue: "live rooms" })}
            value={liveCount}
            sub={liveCount > 0 ? t("groups:hub.liveNow", { defaultValue: "happening now" }) : undefined}
          />
          <StatCard
            icon={Target}
            tone="teal"
            label={t("groups:hub.statChallenges", { defaultValue: "challenges" })}
            value={dashboard === undefined ? <SkeletonLine className="h-7 w-10" /> : (dashboard?.activeChallengesCount ?? 0)}
          />
        </div>

        {/* Member row */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="type-mono text-[9px] uppercase tracking-wider text-muted-foreground/70">
              {t("groups:hub.inThisSquad", { defaultValue: "in this squad" })}
            </p>
            <div className="mt-2 flex items-center gap-3">
              <div className="flex -space-x-2">
                {membersPreview.map((m) => (
                  <div
                    key={m.userId}
                    title={m.name}
                    className={cn(
                      "flex size-9 items-center justify-center rounded-full border-2 border-background bg-amber-400/15 font-mono text-[10px] font-bold text-amber-300",
                      m.isMe && "ring-2 ring-primary/50",
                    )}
                  >
                    {initialsOf(m.name)}
                  </div>
                ))}
                {members && members.members.length > 5 && (
                  <div className="flex size-9 items-center justify-center rounded-full border-2 border-background bg-white/5 font-mono text-[10px] font-bold text-muted-foreground">
                    +{members.members.length - 5}
                  </div>
                )}
              </div>
              <span className="type-caption text-muted-foreground">
                {group.memberCount} {t("groups:hub.chipMembers", { defaultValue: "member" })}
                {group.memberCount === 1 ? "" : "s"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onLeave}
            className="interactive-press flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-white/[0.02] px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground transition-colors hover:border-rose-400/30 hover:bg-rose-400/[0.06] hover:text-rose-300"
          >
            <LogOut className="size-3.5" /> {t("groups:hub.leaveSquad", { defaultValue: "Leave squad" })}
          </button>
        </div>
      </div>
    </motion.section>
  );
}

/**
 * SquadTabBar — the SAME 11 tabs as the old page, on one horizontally
 * scrollable rail: icons + labels always visible, edge-fade scroll hints,
 * strong active state and the live-battle pulse on Battles.
 */
function SquadTabBar({
  activeTab,
  onTabChange,
  hasLiveBattle,
}: {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  hasLiveBattle: boolean;
}) {
  const { t } = useTranslation(["groups"]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => {
      setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
      setCanScrollLeft(el.scrollLeft > 4);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  const tabs: { tab: TabKey; icon: ReactNode; label: string }[] = [
    { tab: "overview", icon: <LayoutDashboard className="size-3.5" />, label: t("groups:tabs.overview", { defaultValue: "Overview" }) },
    { tab: "leaderboard", icon: <Trophy className="size-3.5" />, label: t("groups:tabs.leaderboard", { defaultValue: "Leaderboard" }) },
    { tab: "challenges", icon: <Target className="size-3.5" />, label: t("groups:tabs.challenges", { defaultValue: "Challenges" }) },
    { tab: "radar", icon: <Radio className="size-3.5" />, label: t("groups:tabs.radar", { defaultValue: "Radar" }) },
    { tab: "tutor", icon: <Brain className="size-3.5" />, label: t("groups:tabs.tutor", { defaultValue: "Squad AI" }) },
    { tab: "battles", icon: <Sword className="size-3.5" />, label: t("groups:tabs.battles", { defaultValue: "Battles" }) },
    { tab: "board", icon: <Pin className="size-3.5" />, label: t("groups:tabs.board", { defaultValue: "Board" }) },
    { tab: "exam", icon: <GraduationCap className="size-3.5" />, label: t("groups:tabs.exam", { defaultValue: "Exam Prep" }) },
    { tab: "members", icon: <Users className="size-3.5" />, label: t("groups:tabs.members", { defaultValue: "Members" }) },
    { tab: "rooms", icon: <MonitorPlay className="size-3.5" />, label: t("groups:tabs.rooms", { defaultValue: "Rooms" }) },
    { tab: "chat", icon: <Sparkles className="size-3.5" />, label: t("groups:tabs.chat", { defaultValue: "Chat" }) },
  ];

  return (
    <div className="relative">
      <div
        className={cn(
          "pointer-events-none absolute left-0 top-0 z-10 h-full w-8 rounded-l-2xl bg-gradient-to-r from-background/90 to-transparent transition-opacity duration-300",
          canScrollLeft ? "opacity-100" : "opacity-0",
        )}
      />
      <div
        className={cn(
          "pointer-events-none absolute right-0 top-0 z-10 h-full w-8 rounded-r-2xl bg-gradient-to-l from-background/90 to-transparent transition-opacity duration-300",
          canScrollRight ? "opacity-100" : "opacity-0",
        )}
      />
      <div
        ref={scrollRef}
        className="glass-soft flex h-auto w-full gap-1 overflow-x-auto rounded-2xl p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label={t("groups:hub.squadTabs", { defaultValue: "Squad tabs" })}
        style={{ scrollbarWidth: "none" }}
      >
        {tabs.map(({ tab, icon, label }) => {
          const active = activeTab === tab;
          const showLiveIndicator = tab === "battles" && hasLiveBattle;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => onTabChange(tab)}
              aria-pressed={active}
              className={cn(
                "interactive-press group relative flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-wider transition-all duration-200",
                active
                  ? "bg-primary/15 text-primary shadow-[0_0_22px_-6px_var(--primary)]"
                  : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground",
              )}
            >
              <span className={cn("transition-transform", active ? "scale-110" : "group-hover:scale-110")}>
                {icon}
              </span>
              <span>{label}</span>
              {active && (
                <span className="absolute -bottom-px left-1/2 h-0.5 w-6 -translate-x-1/2 rounded-full bg-primary" />
              )}
              {showLiveIndicator && (
                <span className="absolute -right-0.5 -top-0.5 flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex size-2 rounded-full bg-rose-400" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EmptyGroupsState({ onCreate, onJoin }: { onCreate: () => void; onJoin: () => void }) {
  const { t } = useTranslation(["groups"]);
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="glass-soft flex flex-col items-center rounded-3xl px-6 py-16 text-center"
    >
      <div className="relative">
        <div className="flex size-16 items-center justify-center rounded-2xl bg-amber-400/10 text-amber-300 shadow-[0_0_40px_-12px_rgb(251,191,36/0.6)]">
          <Users className="size-7" />
        </div>
        <div className="absolute -right-1 -top-1 flex size-6 items-center justify-center rounded-lg bg-premium/15 text-premium shadow-[0_0_12px_-4px_rgb(245_197_66/0.8)]">
          <Sparkles className="size-3" />
        </div>
      </div>
      <h3 className="type-h3 mt-6 text-foreground">
        {t("groups:hub.noSquads", { defaultValue: "No squads yet" })}
      </h3>
      <p className="type-body mt-2 max-w-sm text-muted-foreground">
        {t("groups:hub.noSquadsBody", {
          defaultValue:
            "Create one and share the invite code, or join a friend's squad with a code they shared.",
        })}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Button className="interactive-press cursor-pointer rounded-xl" onClick={onCreate}>
          <Plus className="size-4" /> {t("groups:hub.createSquad", { defaultValue: "Create a squad" })}
        </Button>
        <Button
          variant="outline"
          className="interactive-press cursor-pointer rounded-xl bg-white/5"
          onClick={onJoin}
        >
          <UserPlus className="size-4" /> {t("groups:joinGroup", { defaultValue: "Join with code" })}
        </Button>
      </div>
      <div className="mt-6 flex items-center gap-2 rounded-xl border border-border bg-white/[0.03] px-4 py-2.5">
        <CircleDot className="size-3.5 text-muted-foreground/50" />
        <span className="type-mono text-[11px] text-muted-foreground/60">
          {t("groups:hub.privacyTip", {
            defaultValue: "tip: squads stay private — only people with the invite code can join",
          })}
        </span>
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// TAB: OVERVIEW — squad mission, streak, accuracy, hours, today's todo
// ═══════════════════════════════════════════════════════════════════════

function SquadOverview({ dashboard }: { dashboard: SquadDashboard | undefined | null }) {
  const { t } = useTranslation(["groups"]);

  if (dashboard === undefined || dashboard === null) {
    return (
      <SectionCard
        title={t("groups:hub.overviewTitle", { defaultValue: "squad overview" })}
        icon={LayoutDashboard}
      >
        <div className="flex flex-col gap-2">
          <SkeletonLine className="h-16 w-full" />
          <SkeletonLine className="h-14 w-full" />
          <SkeletonLine className="h-14 w-full" />
        </div>
      </SectionCard>
    );
  }

  const missionPct =
    dashboard.todayMission && dashboard.todayMission.target > 0
      ? Math.min(100, Math.round((dashboard.todayMission.achieved / dashboard.todayMission.target) * 100))
      : 0;

  return (
    <SectionCard
      title={t("groups:hub.overviewTitle", { defaultValue: "squad overview" })}
      icon={LayoutDashboard}
      className="overflow-hidden"
    >
      <div className="flex flex-col gap-5">
        {/* Squad mission card */}
        <div className="glass-soft rounded-2xl border border-amber-400/15 bg-amber-400/[0.04] p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
                <Target className="size-3.5" /> {t("groups:hub.todaysMission", { defaultValue: "Today's Squad Mission" })}
              </p>
              <p className="mt-1 type-h2 text-foreground">
                {dashboard.todayMission
                  ? `${dashboard.todayMission.achieved} / ${dashboard.todayMission.target} ${t("groups:hub.studyActions", { defaultValue: "study actions" })}`
                  : t("groups:hub.missionLoading", { defaultValue: "Mission loading…" })}
              </p>
            </div>
            {dashboard.todayMission?.completed && (
              <Badge className="border-emerald-400/30 bg-emerald-400/10 text-emerald-300">
                <CheckCircle2 className="size-3" /> {t("groups:hub.complete", { defaultValue: "Complete" })}
              </Badge>
            )}
          </div>
          <div className="mt-4">
            <ProgressBar value={missionPct} />
            <p className="mt-2 font-mono text-[11px] text-muted-foreground">
              {missionPct}% —{" "}
              {dashboard.todayMission?.completed
                ? t("groups:hub.missionDone", { defaultValue: "Squad hit today's target! 🎉" })
                : t("groups:hub.keepStudying", { defaultValue: "Keep studying together." })}
            </p>
          </div>
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard icon={Flame} tone="terracotta" label={t("groups:hub.statStreak", { defaultValue: "squad streak" })} value={dashboard.squadStreakDays} sub={t("groups:hub.days", { defaultValue: "days" })} />
          <StatCard icon={Brain} tone="plum" label={t("groups:hub.statAccuracy", { defaultValue: "avg accuracy" })} value={`${dashboard.avgAccuracy}%`} />
          <StatCard icon={Clock} tone="teal" label={t("groups:hub.statHours", { defaultValue: "studied this week" })} value={`${dashboard.weekHours}h`} />
          <StatCard icon={Trophy} tone="gold" label={t("groups:hub.statXp", { defaultValue: "XP this week" })} value={dashboard.weekXp} />
        </div>

        {/* Live battle banner */}
        {(dashboard.liveBattleId || dashboard.lobbyBattleId) && (
          <div className="glass-soft flex items-center justify-between gap-3 rounded-2xl border border-rose-400/20 bg-rose-400/[0.04] p-4">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-xl bg-rose-400/15 text-rose-300">
                <Sword className="size-4" />
              </div>
              <div>
                <p className="type-body font-bold text-foreground">
                  {dashboard.liveBattleId
                    ? t("groups:hub.battleLive", { defaultValue: "Quiz battle live now!" })
                    : t("groups:hub.battleLobby", { defaultValue: "Quiz battle in lobby" })}
                </p>
                <p className="type-caption text-muted-foreground">
                  {dashboard.liveBattleId
                    ? t("groups:hub.joinBeforeEnds", { defaultValue: "Join before it ends." })
                    : t("groups:hub.joinBeforeStarts", { defaultValue: "Join the lobby before it starts." })}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Today's squad todo */}
        <div className="glass-soft rounded-2xl p-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
            {t("groups:hub.todaysTodo", { defaultValue: "today's squad todo" })}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5 rounded-lg border border-border bg-white/[0.03] px-3 py-1.5 type-caption">
              <Brain className="size-3.5 text-violet-300" />{" "}
              {t("groups:hub.flashcardsDue", {
                defaultValue: "{{count}} flashcards due",
                count: dashboard.todaysTodo.dueFlashcards,
              })}
            </span>
            <span className="flex items-center gap-1.5 rounded-lg border border-border bg-white/[0.03] px-3 py-1.5 type-caption">
              <CalendarIcon className="size-3.5 text-teal-300" />{" "}
              {t("groups:hub.calendarEvents", {
                defaultValue: "{{count}} calendar event{{plural}}",
                count: dashboard.todaysTodo.calendarEvents,
                plural: dashboard.todaysTodo.calendarEvents === 1 ? "" : "s",
              })}
            </span>
          </div>
          {dashboard.todaysTodo.calendarTitles.length > 0 && (
            <div className="mt-3 flex flex-col gap-1">
              {dashboard.todaysTodo.calendarTitles.map((title, i) => (
                <p key={i} className="type-caption text-muted-foreground">
                  • {title}
                </p>
              ))}
            </div>
          )}
        </div>

        {/* Members progress today */}
        <div className="glass-soft rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
              {t("groups:hub.todaysStatus", { defaultValue: "today's squad status" })}
            </p>
            <Badge className="border-emerald-400/30 bg-emerald-400/10 text-emerald-300">
              {dashboard.membersStudied} / {dashboard.memberCount} {t("groups:hub.studied", { defaultValue: "studied" })}
            </Badge>
          </div>
          <p className="mt-2 type-caption text-muted-foreground">
            {dashboard.membersRemaining > 0
              ? t("groups:hub.membersRemaining", {
                  defaultValue: "{{count}} member{{plural}} need{{verb}} to complete today's mission.",
                  count: dashboard.membersRemaining,
                  plural: dashboard.membersRemaining === 1 ? "" : "s",
                  verb: dashboard.membersRemaining === 1 ? "s" : "",
                })
              : t("groups:hub.allStudied", { defaultValue: "Every member studied today — elite squad! 🏆" })}
          </p>
          <div className="mt-3 flex flex-col gap-1.5">
            {dashboard.memberStatus.slice(0, 6).map((m, i) => (
              <div
                key={m.userId}
                className="flex items-center gap-2.5 rounded-lg border border-border bg-white/[0.02] px-3 py-2"
              >
                <div className="font-mono text-[10px] font-bold text-muted-foreground">#{i + 1}</div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate type-caption font-semibold">
                    {m.name}
                    {m.role === "owner" && <Crown className="size-3 text-amber-300" />}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-muted-foreground">{m.xpThisWeek} XP</span>
                  {m.studiedToday ? (
                    <span className="flex items-center gap-1 text-emerald-300">
                      <CheckCircle2 className="size-3.5" />
                    </span>
                  ) : (
                    <span className="text-muted-foreground/50">
                      <CircleDot className="size-3" />
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SectionCard>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// TAB: LEADERBOARD — multi-metric, XP-primary
// ═══════════════════════════════════════════════════════════════════════

function SquadLeaderboard({ groupId }: { groupId: Id<"studyGroups"> }) {
  const { t } = useTranslation(["groups"]);
  const [metric, setMetric] = useState<MetricKey>("xp");
  const leaderboard = useQuery(api.squads.getSquadLeaderboard, { groupId, metric });

  const metricMeta: Record<MetricKey, { icon: ReactNode; label: string }> = {
    xp: { icon: <Trophy className="size-3.5" />, label: t("groups:leaderboard2.xp", { defaultValue: "Weekly XP" }) },
    streak: { icon: <Flame className="size-3.5" />, label: t("groups:leaderboard2.streak", { defaultValue: "Streak" }) },
    recall: { icon: <Brain className="size-3.5" />, label: t("groups:leaderboard2.recall", { defaultValue: "Recall" }) },
    study_time: { icon: <Clock className="size-3.5" />, label: t("groups:leaderboard2.study_time", { defaultValue: "Study Time" }) },
    quiz_accuracy: { icon: <Target className="size-3.5" />, label: t("groups:leaderboard2.quiz_accuracy", { defaultValue: "Quiz Accuracy" }) },
  };

  return (
    <SectionCard
      title={t("groups:hub.leaderboardTitle", { defaultValue: "squad leaderboard" })}
      icon={Trophy}
    >
      <div className="flex flex-col gap-4">
        {/* Metric picker */}
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(metricMeta) as MetricKey[]).map((m) => (
            <ChipToggle key={m} active={metric === m} onClick={() => setMetric(m)}>
              {metricMeta[m].icon}
              {metricMeta[m].label}
            </ChipToggle>
          ))}
        </div>

        {/* Rows */}
        {!leaderboard ? (
          <div className="flex flex-col gap-2">
            <SkeletonLine className="h-14 w-full" />
            <SkeletonLine className="h-14 w-full" />
            <SkeletonLine className="h-14 w-full" />
          </div>
        ) : leaderboard.rows.length === 0 ? (
          <EmptyState icon={Users} title={t("groups:leaderboard2.noMembers", { defaultValue: "No members yet." })} />
        ) : (
          <div className="flex flex-col gap-2">
            {leaderboard.rows.map((row, i) => {
              const isPodium = i < 3;
              return (
                <motion.div
                  key={row.userId}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.35, delay: 0.04 * Math.min(i, 10), ease: [0.22, 1, 0.36, 1] }}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition-colors",
                    row.isMe
                      ? "border-primary/30 bg-primary/10"
                      : "border-border bg-card",
                    i === 0
                      ? "border-amber-400/20 shadow-[0_0_28px_-4px_oklch(0.75_0.15_85)]"
                      : i === 1
                        ? "border-slate-300/15 shadow-[0_0_20px_-4px_oklch(0.7_0.01_250)]"
                        : i === 2
                          ? "border-orange-400/15 shadow-[0_0_20px_-4px_oklch(0.7_0.12_60)]"
                          : "",
                  )}
                >
                  {/* Rank badge */}
                  <div
                    className={cn(
                      "flex shrink-0 items-center justify-center rounded-xl",
                      isPodium ? "size-9" : "size-8",
                      i === 0
                        ? "bg-gradient-to-br from-amber-400/20 to-amber-500/5 text-amber-300 shadow-[0_0_12px_-4px_rgb(245_197_66/0.5)]"
                        : i === 1
                          ? "bg-gradient-to-br from-slate-300/20 to-slate-400/5 text-slate-200 shadow-[0_0_12px_-4px_rgb(180_195_210/0.4)]"
                          : i === 2
                            ? "bg-gradient-to-br from-orange-400/20 to-orange-500/5 text-orange-300 shadow-[0_0_12px_-4px_rgb(180_130_70/0.4)]"
                            : "bg-white/5 text-muted-foreground",
                      isPodium ? "font-mono text-sm font-extrabold" : "font-mono text-sm font-bold",
                    )}
                  >
                    {isPodium ? (
                      <Medal className={cn("size-4", i === 0 && "text-amber-300", i === 1 && "text-slate-200", i === 2 && "text-orange-300")} />
                    ) : (
                      i + 1
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate type-body font-semibold">
                      {row.name}
                      {row.isMe && (
                        <Badge className="border-amber-400/30 bg-amber-400/10 text-amber-300">you</Badge>
                      )}
                      {row.role === "owner" && <Crown className="size-3 text-amber-300" />}
                    </p>
                    <p className="mt-0.5 flex items-center gap-2 type-caption text-muted-foreground">
                      <MetricValue metric={metric} row={row} />
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={cn(
                        "flex items-center justify-end gap-1 font-mono font-extrabold tabular-nums",
                        i === 0 ? "type-h2 text-gradient" : i < 3 ? "text-base text-primary" : "text-sm text-primary",
                      )}
                    >
                      <Trophy className={cn("size-3.5", i === 0 && "text-amber-300", i === 1 && "text-slate-300", i === 2 && "text-orange-300")} />{" "}
                      {row.xpThisWeek}
                    </p>
                    <p className="type-caption uppercase tracking-wide text-muted-foreground">
                      {t("groups:leaderboard2.metricXp", { defaultValue: "xp this week" })}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
        <p className="border-t border-white/[0.06] pt-3 type-caption text-muted-foreground/80">
          {t("groups:leaderboard2.xpIsPrimary", {
            defaultValue: "Primary rank is always XP — secondary metrics are context, never the official order.",
          })}
        </p>
      </div>
    </SectionCard>
  );
}

function MetricValue({
  metric,
  row,
}: {
  metric: MetricKey;
  row: { streak: number; hoursThisWeek: number; quizAccuracy: number; recall: number; quizAttempts: number };
}) {
  switch (metric) {
    case "xp":
      return (
        <>
          <Clock className="size-3" /> {row.hoursThisWeek} h · {row.quizAttempts} quiz
          {row.quizAttempts === 1 ? "" : "zes"}
        </>
      );
    case "streak":
      return (
        <>
          <Flame className="size-3" /> {row.streak} day streak
        </>
      );
    case "recall":
      return (
        <>
          <Brain className="size-3" /> {row.recall}% memory strength
        </>
      );
    case "study_time":
      return (
        <>
          <Clock className="size-3" /> {row.hoursThisWeek} h studied
        </>
      );
    case "quiz_accuracy":
      return (
        <>
          <Target className="size-3" /> {row.quizAccuracy}% accuracy
        </>
      );
  }
}

// ═══════════════════════════════════════════════════════════════════════
// TAB: CHALLENGES
// ═══════════════════════════════════════════════════════════════════════

function SquadChallenges({
  groupId,
  subjects,
  myRole,
}: {
  groupId: Id<"studyGroups">;
  subjects: { _id: Id<"subjects">; name: string }[];
  myRole: string;
}) {
  const friendlyError = useFriendlyError();
  const { t } = useTranslation(["groups"]);
  const challenges = useQuery(api.squads.listSquadChallenges, { groupId });
  const createChallenge = useMutation(api.squads.createSquadChallenge);
  const bumpChallenge = useMutation(api.squads.bumpChallengeProgress);
  const abandonChallenge = useMutation(api.squads.abandonSquadChallenge);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<"flashcards" | "quizzes" | "study_time" | "chapters_read" | "streak">("flashcards");
  const [goal, setGoal] = useState("500");
  const [unit, setUnit] = useState("cards");
  const [subjectId, setSubjectId] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [topic, setTopic] = useState("");
  const [duration, setDuration] = useState("7");
  const [rewardXp, setRewardXp] = useState("200");
  const [creating, setCreating] = useState(false);

  const canCreate = myRole === "owner" || myRole === "admin" || myRole === "mentor";

  const typeUnitMap: Record<typeof type, string> = {
    flashcards: "cards",
    quizzes: "quizzes",
    study_time: "hours",
    chapters_read: "chapters",
    streak: "days",
  };

  const handleCreate = async () => {
    if (!title.trim()) {
      toast.error(t("groups:hub.titleRequired", { defaultValue: "Title is required." }));
      return;
    }
    const goalNum = parseInt(goal, 10);
    const durNum = parseInt(duration, 10);
    const xpNum = parseInt(rewardXp, 10);
    if (isNaN(goalNum) || goalNum <= 0) {
      toast.error(t("groups:hub.goalPositive", { defaultValue: "Goal must be a positive number." }));
      return;
    }
    setCreating(true);
    try {
      await createChallenge({
        groupId,
        title: title.trim(),
        type,
        goal: goalNum,
        unit,
        subjectId: (subjectId || undefined) as Id<"subjects"> | undefined,
        subjectName: subjectName || t("groups:hub.allSubjects", { defaultValue: "All subjects" }),
        topicName: topic.trim() || undefined,
        endsInDays: durNum,
        rewardXp: isNaN(xpNum) ? undefined : xpNum,
      });
      toast.success(
        t("groups:hub.challengeStarted", { defaultValue: "Challenge started — your squad can contribute now." }),
      );
      setCreateOpen(false);
      setTitle("");
      setGoal("500");
      setTopic("");
      setSubjectId("");
      setSubjectName("");
    } catch (error) {
      toast.error(friendlyError(error, t("groups:hub.challengeFailed", { defaultValue: "Could not start the challenge." })));
    } finally {
      setCreating(false);
    }
  };

  return (
    <SectionCard
      title={t("groups:hub.challengesTitle", { defaultValue: "squad challenges" })}
      icon={Target}
      actions={
        canCreate ? (
          <Button
            size="sm"
            className="interactive-press cursor-pointer rounded-xl"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-4" /> {t("groups:challenges.create", { defaultValue: "Start a challenge" })}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3">
        {!challenges ? (
          <div className="flex flex-col gap-2">
            <SkeletonLine className="h-32 w-full" />
            <SkeletonLine className="h-32 w-full" />
          </div>
        ) : challenges.length === 0 ? (
          <EmptyState
            icon={Target}
            title={t("groups:challenges.noActive", {
              defaultValue: "No active challenges. Start one to get the squad moving.",
            })}
          />
        ) : (
          challenges.map((c, i) => {
            const endsInMs = c.endsAt - Date.now();
            const endsInDays = Math.floor(endsInMs / (24 * 60 * 60 * 1000));
            const endsInHours = Math.floor((endsInMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
            const ended = endsInMs <= 0 || c.status !== "active";
            return (
              <motion.div
                key={c.challengeId}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.06, ease: "easeOut" }}
                className={cn(
                  "glass-soft rounded-2xl border p-4",
                  c.achieved
                    ? "border-emerald-400/25 bg-emerald-400/[0.04]"
                    : ended
                      ? "border-border opacity-60"
                      : "border-amber-400/15 bg-amber-400/[0.02]",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 type-body font-bold">
                      {c.achieved && <CheckCircle2 className="size-4 text-emerald-300" />}
                      {c.title}
                    </p>
                    <p className="mt-0.5 type-caption text-muted-foreground">
                      {c.subjectName}
                      {c.topicName ? ` · ${c.topicName}` : ""}
                    </p>
                  </div>
                  <Badge
                    className={cn(
                      "border-border",
                      c.achieved
                        ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                        : ended
                          ? "bg-white/5 text-muted-foreground"
                          : "border-amber-400/30 bg-amber-400/10 text-amber-300",
                    )}
                  >
                    {c.achieved
                      ? t("groups:challenges.achieved", { defaultValue: "Achieved 🎉" })
                      : ended
                        ? t("groups:challenges.ended", { defaultValue: "Ended" })
                        : t("groups:challenges.endsIn", {
                            defaultValue: "Ends in {{days}}d {{hours}}h",
                            days: endsInDays,
                            hours: endsInHours,
                          })}
                  </Badge>
                </div>

                <div className="mt-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">
                      {t("groups:challenges.progress", { defaultValue: "Progress" })}
                    </span>
                    <span className="font-mono text-xs font-bold text-foreground">
                      {c.totalProgress} / {c.goal} {c.unit}
                    </span>
                  </div>
                  <ProgressBar value={c.progressPct} className="mt-1.5 h-2" />
                </div>

                {c.perMember.length > 0 && (
                  <div className="mt-3">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
                      {t("groups:challenges.perMember", { defaultValue: "per-member breakdown" })}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {c.perMember.map((m) => (
                        <span
                          key={m.userId}
                          className="rounded-lg border border-border bg-white/[0.03] px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                        >
                          {m.name.split(/\s+/)[0]}: <span className="font-bold text-foreground">{m.count}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between gap-2">
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {t("groups:challenges.reward", { defaultValue: "Reward" })}:{" "}
                    <span className="font-bold text-amber-300">
                      {t("groups:challenges.xpEach", { defaultValue: "+{{xp}} XP each", xp: c.rewardXp })}
                    </span>
                  </p>
                  {!ended && !c.achieved && (
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="interactive-press cursor-pointer rounded-lg bg-white/5"
                        onClick={() => void bumpChallenge({ challengeId: c.challengeId, delta: 1 })}
                      >
                        <Plus className="size-3" /> {t("groups:challenges.contribute", { defaultValue: "Contribute +1" })}
                      </Button>
                      {(myRole === "owner" || myRole === "admin") && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="cursor-pointer rounded-lg text-rose-300 hover:bg-rose-400/10"
                          onClick={() => {
                            if (window.confirm(t("groups:challenges.abandonConfirm", { defaultValue: "Abandon this challenge? Progress will be lost." }))) {
                              void abandonChallenge({ challengeId: c.challengeId })
                                .then(() => toast.success(t("groups:hub.abandoned", { defaultValue: "Challenge abandoned." })))
                                .catch((e) => toast.error(friendlyError(e, t("groups:hub.abandonFailed", { defaultValue: "Could not abandon." }))));
                            }
                          }}
                        >
                          {t("groups:challenges.abandon", { defaultValue: "Abandon" })}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="glass-panel max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Target className="size-4 text-amber-300" />{" "}
              {t("groups:challenges.createTitle", { defaultValue: "Start a squad challenge" })}
            </DialogTitle>
            <DialogDescription>
              {t("groups:challenges.createSubtitle", {
                defaultValue:
                  "Pick a goal, set a deadline, and your squad works together to hit it. When complete, every member gets XP.",
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground">
                {t("groups:challenges.challengeTitle", { defaultValue: "Title" })}
              </span>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("groups:hub.titlePlaceholder", { defaultValue: "e.g. Genetics Grind 🧬" })}
                className="h-10 rounded-xl bg-white/5"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {t("groups:challenges.type", { defaultValue: "Type" })}
                </span>
                <Select
                  value={type}
                  onValueChange={(v) => {
                    setType(v as typeof type);
                    setUnit(typeUnitMap[v as typeof type] ?? unit);
                  }}
                >
                  <SelectTrigger className="h-10 rounded-xl bg-white/5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="flashcards">{t("groups:challenges.typeFlashcards", { defaultValue: "Flashcards reviewed" })}</SelectItem>
                    <SelectItem value="quizzes">{t("groups:challenges.typeQuizzes", { defaultValue: "Quizzes completed" })}</SelectItem>
                    <SelectItem value="study_time">{t("groups:challenges.typeStudyTime", { defaultValue: "Study time (hours)" })}</SelectItem>
                    <SelectItem value="chapters_read">{t("groups:challenges.typeChaptersRead", { defaultValue: "Chapters read" })}</SelectItem>
                    <SelectItem value="streak">{t("groups:challenges.typeStreak", { defaultValue: "Squad streak (days)" })}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {t("groups:challenges.goal", { defaultValue: "Goal" })}
                </span>
                <Input
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  inputMode="numeric"
                  className="h-10 rounded-xl bg-white/5"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {t("groups:challenges.unit", { defaultValue: "Unit" })}
                </span>
                <Input
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="h-10 rounded-xl bg-white/5"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {t("groups:challenges.subject", { defaultValue: "Subject (optional)" })}
                </span>
                <Select
                  value={subjectId || "all"}
                  onValueChange={(v) => {
                    if (v === "all") {
                      setSubjectId("");
                      setSubjectName("");
                    } else {
                      setSubjectId(v);
                      const subj = subjects.find((s) => s._id === v);
                      setSubjectName(subj?.name ?? "");
                    }
                  }}
                >
                  <SelectTrigger className="h-10 rounded-xl bg-white/5">
                    <SelectValue placeholder={t("groups:hub.allSubjects", { defaultValue: "All subjects" })} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("groups:hub.allSubjects", { defaultValue: "All subjects" })}</SelectItem>
                    {subjects.map((s) => (
                      <SelectItem key={s._id} value={s._id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground">
                {t("groups:challenges.topic", { defaultValue: "Topic (optional)" })}
              </span>
              <Input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={t("groups:hub.topicPlaceholder", { defaultValue: "e.g. Genetics, Integration" })}
                className="h-10 rounded-xl bg-white/5"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {t("groups:challenges.duration", { defaultValue: "Duration (days)" })}
                </span>
                <Input
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  inputMode="numeric"
                  className="h-10 rounded-xl bg-white/5"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {t("groups:challenges.rewardXp", { defaultValue: "Reward XP / member" })}
                </span>
                <Input
                  value={rewardXp}
                  onChange={(e) => setRewardXp(e.target.value)}
                  inputMode="numeric"
                  className="h-10 rounded-xl bg-white/5"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="cursor-pointer rounded-xl bg-white/5"
              onClick={() => setCreateOpen(false)}
            >
              {t("groups:board.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button className="cursor-pointer rounded-xl" onClick={() => void handleCreate()} disabled={creating}>
              {creating
                ? t("groups:hub.starting", { defaultValue: "Starting…" })
                : t("groups:challenges.start", { defaultValue: "Start challenge" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// TAB: WEAKNESS RADAR — aggregated anonymous counts, never per-member
// ═══════════════════════════════════════════════════════════════════════

function SquadRadar({ groupId }: { groupId: Id<"studyGroups"> }) {
  const { t } = useTranslation(["groups"]);
  const radar = useQuery(api.squads.getSquadWeaknessRadar, { groupId });

  const severityMeta: Record<"red" | "amber" | "yellow" | "green", { label: string; color: string }> = {
    red: { label: "🔴", color: "border-rose-400/30 bg-rose-400/[0.06] text-rose-300" },
    amber: { label: "🟠", color: "border-orange-400/30 bg-orange-400/[0.06] text-orange-300" },
    yellow: { label: "🟡", color: "border-yellow-400/30 bg-yellow-400/[0.06] text-yellow-300" },
    green: { label: "🟢", color: "border-emerald-400/30 bg-emerald-400/[0.06] text-emerald-300" },
  };

  return (
    <SectionCard
      title={t("groups:hub.radarTitle", { defaultValue: "shared weakness radar" })}
      icon={Radio}
    >
      <div className="flex flex-col gap-3">
        {!radar ? (
          <SkeletonLine className="h-32 w-full" />
        ) : radar.length === 0 ? (
          <EmptyState
            icon={Radio}
            title={t("groups:radar.noData", {
              defaultValue: "Not enough flashcard data yet. Study more to populate the radar.",
            })}
          />
        ) : (
          radar.map((r, i) => {
            const meta = severityMeta[r.severity];
            return (
              <motion.div
                key={r.subjectId}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.06, ease: "easeOut" }}
                className={cn("rounded-2xl border p-4", meta.color)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="type-body font-bold">
                      {meta.label} {r.subjectName}
                    </p>
                    <p className="mt-0.5 type-caption">
                      {t("groups:radar.struggling", {
                        defaultValue: "{{count}} member{{plural}} struggling",
                        count: r.strugglingCount,
                        plural: r.strugglingCount === 1 ? "" : "s",
                      })}{" "}
                      · {t("groups:radar.avgStrength", { defaultValue: "{{pct}}% avg strength", pct: r.avgStrengthPct })}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-2xl font-extrabold tabular-nums">{r.avgStrengthPct}%</p>
                  </div>
                </div>
                <div className="mt-2">
                  <ProgressBar value={r.avgStrengthPct} className="h-2" />
                </div>
              </motion.div>
            );
          })
        )}
        <div className="glass-soft mt-1 rounded-2xl border border-violet-400/20 bg-violet-400/[0.04] p-4">
          <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-violet-300">
            <Brain className="size-3.5" /> {t("groups:radar.recommendation", { defaultValue: "AI Recommendation" })}
          </p>
          {radar && radar.length > 0 ? (
            <p className="mt-1.5 type-body text-foreground">
              {t("groups:hub.radarRecommendation", {
                defaultValue:
                  "Generate a squad AI tutor session on {{subject}} — it's where your squad struggles most. Then start a quiz battle to drill it together.",
                subject: radar[0].subjectName,
              })}
            </p>
          ) : (
            <p className="mt-1.5 type-caption text-muted-foreground">
              {t("groups:hub.radarNoData", {
                defaultValue: "Study more flashcards — the radar will populate.",
              })}
            </p>
          )}
        </div>
      </div>
    </SectionCard>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// TAB: SQUAD AI TUTOR
// ═══════════════════════════════════════════════════════════════════════

function SquadTutor({
  groupId,
  subjects,
}: {
  groupId: Id<"studyGroups">;
  subjects: { _id: Id<"subjects">; name: string }[];
}) {
  const friendlyError = useFriendlyError();
  const { t } = useTranslation(["groups"]);
  const threads = useQuery(api.squads.listSquadAIThreads, { groupId });
  const askSquadAI = useAction(api.squads.askSquadAI);

  const [topic, setTopic] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [generating, setGenerating] = useState(false);
  const [selectedThreadId, setSelectedThreadId] = useState<Id<"squadAIThreads"> | null>(null);
  const selectedThread = useQuery(
    api.squads.getSquadAIThread,
    selectedThreadId ? { threadId: selectedThreadId } : "skip",
  );

  const handleGenerate = async () => {
    if (!topic.trim()) {
      toast.error(t("groups:hub.enterTopic", { defaultValue: "Enter a topic." }));
      return;
    }
    setGenerating(true);
    try {
      const result = await askSquadAI({
        groupId,
        topicName: topic.trim(),
        subjectName: subjectName || "General",
      });
      toast.success(t("groups:hub.aiReady", { defaultValue: "Squad AI material ready!" }));
      setSelectedThreadId(result.threadId);
      setTopic("");
    } catch (error) {
      toast.error(friendlyError(error, t("groups:hub.aiFailed", { defaultValue: "Could not generate. Try again." })));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <SectionCard
      title={t("groups:hub.aiTitle", { defaultValue: "squad AI tutor" })}
      icon={Brain}
    >
      <div className="flex flex-col gap-4">
        {/* Generate form */}
        <div className="glass-soft rounded-2xl border border-violet-400/15 bg-violet-400/[0.03] p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground">
                {t("groups:tutor.topic", { defaultValue: "Topic" })}
              </span>
              <Input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={t("groups:hub.topicPlaceholder2", { defaultValue: "e.g. Integration — substitution" })}
                className="h-10 rounded-xl bg-white/5"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground">
                {t("groups:tutor.subject", { defaultValue: "Subject (optional)" })}
              </span>
              <Select
                value={subjectId || "all"}
                onValueChange={(v) => {
                  if (v === "all") {
                    setSubjectId("");
                    setSubjectName("");
                  } else {
                    setSubjectId(v);
                    const subj = subjects.find((s) => s._id === v);
                    setSubjectName(subj?.name ?? "");
                  }
                }}
              >
                <SelectTrigger className="h-10 rounded-xl bg-white/5">
                  <SelectValue placeholder="General" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">General</SelectItem>
                  {subjects.map((s) => (
                    <SelectItem key={s._id} value={s._id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button
            className="mt-3 interactive-press w-full cursor-pointer rounded-xl"
            onClick={() => void handleGenerate()}
            disabled={generating}
          >
            <Sparkles className="size-4" />{" "}
            {generating
              ? t("groups:hub.aiGenerating", { defaultValue: "Generating squad material…" })
              : t("groups:tutor.generate", { defaultValue: "Generate squad material" })}
          </Button>
        </div>

        {/* Selected thread (full view) */}
        {selectedThread && (
          <div className="glass-soft rounded-2xl border border-violet-400/20 bg-violet-400/[0.04] p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-violet-300">
                  {t("groups:hub.aiSession", { defaultValue: "AI tutor session" })}
                </p>
                <p className="mt-1 type-h3 text-foreground">{selectedThread.topicName}</p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="cursor-pointer rounded-lg text-muted-foreground"
                onClick={() => setSelectedThreadId(null)}
              >
                {t("groups:hub.close", { defaultValue: "Close" })}
              </Button>
            </div>
            <div className="mt-3">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
                {t("groups:tutor.explanation", { defaultValue: "Explanation" })}
              </p>
              <p className="mt-1 whitespace-pre-line type-body text-foreground/90">
                {selectedThread.explanation}
              </p>
            </div>
            {selectedThread.miniQuiz && (
              <div className="mt-4 rounded-xl border border-violet-400/20 bg-violet-400/[0.05] p-3">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-violet-300">
                  {t("groups:hub.miniQuizHint", { defaultValue: "Mini quiz — start a battle from this!" })}
                </p>
                <p className="mt-1 type-caption text-muted-foreground">
                  {t("groups:hub.miniQuizBody", {
                    defaultValue:
                      "Head to the Quiz Battles tab and pick this topic — the AI will generate fresh questions for the squad.",
                  })}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Recent threads */}
        <div>
          <p className="px-1 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
            {t("groups:tutor.recent", { defaultValue: "Recent squad AI sessions" })}
          </p>
          <div className="mt-2 flex flex-col gap-2">
            {!threads ? (
              <SkeletonLine className="h-16 w-full" />
            ) : threads.length === 0 ? (
              <p className="py-4 text-center type-caption text-muted-foreground">
                {t("groups:tutor.noRecent", { defaultValue: "No AI sessions yet." })}
              </p>
            ) : (
              threads.map((th) => (
                <button
                  key={th.threadId}
                  type="button"
                  onClick={() => setSelectedThreadId(th.threadId)}
                  className={cn(
                    "glass-soft flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors hover:border-violet-400/30 hover:bg-violet-400/[0.04]",
                    selectedThreadId === th.threadId && "border-violet-400/40 bg-violet-400/[0.06]",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate type-body font-semibold">{th.topicName}</p>
                    <p className="mt-0.5 line-clamp-2 type-caption text-muted-foreground">
                      {th.explanationPreview}…
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {th.hasMiniQuiz && (
                      <Badge className="border-violet-400/30 bg-violet-400/10 text-violet-300">
                        <Sword className="size-2.5" /> quiz
                      </Badge>
                    )}
                    {th.hasFlashcards && (
                      <Badge className="border-amber-400/30 bg-amber-400/10 text-amber-300">
                        <Brain className="size-2.5" /> cards
                      </Badge>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </SectionCard>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// TAB: QUIZ BATTLES
// ═══════════════════════════════════════════════════════════════════════

function SquadBattles({
  groupId,
  subjects,
  myRole,
}: {
  groupId: Id<"studyGroups">;
  subjects: { _id: Id<"subjects">; name: string }[];
  myRole: string;
}) {
  const friendlyError = useFriendlyError();
  const { t } = useTranslation(["groups"]);
  const battle = useQuery(api.squads.getActiveSquadBattle, { groupId });
  const completed = useQuery(api.squads.getLatestCompletedBattle, { groupId });
  const createBattle = useAction(api.squads.createSquadQuizBattle);
  const joinBattle = useMutation(api.squads.joinSquadBattle);
  const startBattle = useMutation(api.squads.startSquadBattle);
  const advanceBattle = useMutation(api.squads.advanceSquadBattle);
  const submitAnswer = useMutation(api.squads.submitSquadBattleAnswer);

  const [topic, setTopic] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [creating, setCreating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const canHost = myRole === "owner" || myRole === "admin" || myRole === "mentor";

  // Active battle view (lobby or live)
  const showActiveBattle = battle && battle.status !== "completed";
  // Completed view
  const showCompleted = !showActiveBattle && completed && completed.status === "completed";

  const handleCreate = async () => {
    if (!topic.trim()) {
      toast.error(t("groups:hub.enterTopic", { defaultValue: "Enter a topic." }));
      return;
    }
    setCreating(true);
    try {
      await createBattle({
        groupId,
        subjectName: subjectName || "General",
        topicName: topic.trim(),
        subjectId: (subjectId || undefined) as Id<"subjects"> | undefined,
      });
      toast.success(
        t("groups:hub.battleLobbyOpen", { defaultValue: "Quiz battle lobby open — your squad can join now." }),
      );
      setCreateOpen(false);
      setTopic("");
    } catch (error) {
      toast.error(friendlyError(error, t("groups:hub.battleFailed", { defaultValue: "Could not create the battle." })));
    } finally {
      setCreating(false);
    }
  };

  const handleAnswer = async (optionIndex: number) => {
    if (!battle || battle.status !== "active") return;
    try {
      await submitAnswer({
        battleId: battle.battleId,
        questionIndex: battle.questionIndex,
        optionIndex,
      });
    } catch (error) {
      toast.error(friendlyError(error, t("groups:hub.answerFailed", { defaultValue: "Could not submit your answer." })));
    }
  };

  const handleJoin = async () => {
    if (!battle) return;
    try {
      await joinBattle({ battleId: battle.battleId });
      toast.success(t("groups:hub.joinedBattle", { defaultValue: "Joined the battle." }));
    } catch (error) {
      toast.error(friendlyError(error, t("groups:hub.joinFailed", { defaultValue: "Could not join." })));
    }
  };

  const handleStart = async () => {
    if (!battle) return;
    try {
      await startBattle({ battleId: battle.battleId });
    } catch (error) {
      toast.error(friendlyError(error, t("groups:hub.startFailed", { defaultValue: "Could not start." })));
    }
  };

  const handleAdvance = async () => {
    if (!battle) return;
    try {
      const result = await advanceBattle({ battleId: battle.battleId });
      if (result.completed) {
        toast.success(t("groups:battles.complete", { defaultValue: "Battle complete 🎉" }));
      }
    } catch (error) {
      toast.error(friendlyError(error, t("groups:hub.advanceFailed", { defaultValue: "Could not advance." })));
    }
  };

  return (
    <SectionCard
      title={t("groups:hub.battlesTitle", { defaultValue: "quiz battles" })}
      icon={Sword}
      actions={
        canHost && !showActiveBattle ? (
          <Button
            size="sm"
            className="interactive-press cursor-pointer rounded-xl"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-4" /> {t("groups:hub.hostBattle", { defaultValue: "Host a battle" })}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {!battle && !completed ? (
          <SkeletonLine className="h-32 w-full" />
        ) : showActiveBattle && battle ? (
          <BattleLiveView
            battle={battle}
            onJoin={handleJoin}
            onStart={handleStart}
            onAdvance={handleAdvance}
            onAnswer={handleAnswer}
          />
        ) : showCompleted && completed ? (
          <BattleCompletedView battle={completed} />
        ) : (
          <EmptyState
            icon={Sword}
            title={t("groups:hub.noBattles", { defaultValue: "No live or lobby battles." })}
            body={
              canHost
                ? t("groups:hub.hostHint", { defaultValue: "Start one as the host." })
                : t("groups:hub.waitHostHint", {
                    defaultValue: "Wait for an owner/admin/mentor to start one.",
                  })
            }
          />
        )}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="glass-panel max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sword className="size-4 text-amber-300" />{" "}
              {t("groups:hub.battleDialogTitle", { defaultValue: "Host a squad quiz battle" })}
            </DialogTitle>
            <DialogDescription>
              {t("groups:hub.battleDialogDesc", {
                defaultValue:
                  "AI writes 10 questions on your topic. Members join the lobby, you start — everyone answers in real-time.",
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground">
                {t("groups:tutor.topic", { defaultValue: "Topic" })}
              </span>
              <Input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={t("groups:hub.topicPlaceholder", { defaultValue: "e.g. Genetics, Integration" })}
                className="h-10 rounded-xl bg-white/5"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground">
                {t("groups:tutor.subject", { defaultValue: "Subject (optional)" })}
              </span>
              <Select
                value={subjectId || "all"}
                onValueChange={(v) => {
                  if (v === "all") {
                    setSubjectId("");
                    setSubjectName("");
                  } else {
                    setSubjectId(v);
                    const subj = subjects.find((s) => s._id === v);
                    setSubjectName(subj?.name ?? "");
                  }
                }}
              >
                <SelectTrigger className="h-10 rounded-xl bg-white/5">
                  <SelectValue placeholder="General" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">General</SelectItem>
                  {subjects.map((s) => (
                    <SelectItem key={s._id} value={s._id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="cursor-pointer rounded-xl bg-white/5"
              onClick={() => setCreateOpen(false)}
            >
              {t("groups:board.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button className="cursor-pointer rounded-xl" onClick={() => void handleCreate()} disabled={creating}>
              {creating
                ? t("groups:battles.generating", { defaultValue: "Generating questions…" })
                : t("groups:hub.generateLobby", { defaultValue: "Generate & open lobby" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}

function BattleLiveView({
  battle,
  onJoin,
  onStart,
  onAdvance,
  onAnswer,
}: {
  battle: ActiveBattleView;
  onJoin: () => void;
  onStart: () => void;
  onAdvance: () => Promise<void>;
  onAnswer: (optionIndex: number) => void;
}) {
  const { t } = useTranslation(["groups"]);
  // Compute time left
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const timeLeftMs = battle.questionEndsAt ? Math.max(0, battle.questionEndsAt - now) : 0;
  const timeLeftSec = Math.ceil(timeLeftMs / 1000);

  // Already answered this question?
  const myAnswer = battle.myAnswers[battle.questionIndex] ?? -1;
  const alreadyAnswered = myAnswer !== -1;

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="glass-soft rounded-2xl border border-rose-400/20 bg-rose-400/[0.04] p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-rose-300">
              ⚔{" "}
              {battle.status === "lobby"
                ? t("groups:hub.lobby", { defaultValue: "lobby" })
                : t("groups:hub.liveBattle", { defaultValue: "live battle" })}
            </p>
            <p className="mt-0.5 type-h3">{battle.topicName}</p>
            <p className="type-caption text-muted-foreground">{battle.subjectName}</p>
          </div>
          {battle.status === "active" && (
            <div className="text-right">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
                {t("groups:hub.question", { defaultValue: "question" })}
              </p>
              <p className="font-mono text-2xl font-extrabold tabular-nums">
                {battle.questionIndex + 1}{" "}
                <span className="text-base text-muted-foreground">/ {battle.totalQuestions}</span>
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Lobby state */}
      {battle.status === "lobby" && (
        <div className="glass-soft flex flex-col items-center rounded-2xl p-6 text-center">
          <p className="type-body">
            {battle.participants.length} {t("groups:hub.inLobby", { defaultValue: "member(s) in the lobby." })}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {battle.participants.map((p) => (
              <Badge key={p.userId} className="border-border bg-white/5 text-muted-foreground">
                {p.name}
              </Badge>
            ))}
          </div>
          <div className="mt-5 flex gap-2">
            {!battle.isParticipant ? (
              <Button className="interactive-press cursor-pointer rounded-xl" onClick={onJoin}>
                <UserPlus className="size-4" /> {t("groups:battles.join", { defaultValue: "Join battle" })}
              </Button>
            ) : (
              <Badge className="border-emerald-400/30 bg-emerald-400/10 text-emerald-300">
                <CheckCircle2 className="size-3" /> {t("groups:battles.joined", { defaultValue: "Joined" })}
              </Badge>
            )}
            {battle.isHost && (
              <Button
                className="interactive-press cursor-pointer rounded-xl"
                onClick={onStart}
                disabled={battle.participants.length < 1}
              >
                <Zap className="size-4" /> {t("groups:battles.startNow", { defaultValue: "Start now" })}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Active state — current question */}
      {battle.status === "active" && battle.currentQuestion && (
        <div className="flex flex-col gap-3">
          <div className="glass-soft rounded-2xl border border-border p-5">
            {/* Timer */}
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">
                {t("groups:battles.questionX", {
                  defaultValue: "Question {{current}} / {{total}}",
                  current: battle.questionIndex + 1,
                  total: battle.totalQuestions,
                })}
              </p>
              <p
                className={cn(
                  "flex items-center gap-1 font-mono text-sm font-bold tabular-nums",
                  timeLeftSec <= 5 ? "text-rose-300" : "text-amber-300",
                )}
              >
                <Timer className="size-3.5" /> {timeLeftSec}s
              </p>
            </div>
            {/* Question */}
            <p className="mt-3 type-body text-foreground">{battle.currentQuestion.question}</p>
            {/* Options */}
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {battle.currentQuestion.options.map((opt, idx) => {
                const isMy = myAnswer === idx;
                const showCorrect = battle.isQuestionDone;
                const isCorrect = showCorrect && idx === battle.currentQuestion!.correctIndex;
                const isMineAndWrong = showCorrect && isMy && idx !== battle.currentQuestion!.correctIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={alreadyAnswered || battle.isQuestionDone}
                    onClick={() => onAnswer(idx)}
                    className={cn(
                      "interactive-press flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed",
                      isCorrect
                        ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                        : isMineAndWrong
                          ? "border-rose-400/40 bg-rose-400/10 text-rose-300"
                          : isMy
                            ? "border-primary/40 bg-primary/10"
                            : "border-border bg-card hover:bg-white/[0.04]",
                    )}
                  >
                    <span className="font-mono text-xs font-bold text-muted-foreground">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="type-body">{opt}</span>
                    {isCorrect && <CheckCircle2 className="ml-auto size-4" />}
                  </button>
                );
              })}
            </div>
            {alreadyAnswered && !battle.isQuestionDone && (
              <p className="mt-3 flex items-center gap-1.5 text-emerald-300 type-caption">
                <CheckCircle2 className="size-3" />{" "}
                {t("groups:hub.answeredWaiting", {
                  defaultValue: "Answered — waiting for the timer or host to advance.",
                })}
              </p>
            )}
            {battle.isQuestionDone && battle.currentQuestion.explanation && (
              <p className="mt-3 rounded-lg border border-border bg-white/[0.03] px-3 py-2 type-caption text-muted-foreground">
                <span className="font-bold text-foreground">
                  {t("groups:hub.explanation", { defaultValue: "Explanation" })}:{" "}
                </span>
                {battle.currentQuestion.explanation}
              </p>
            )}
          </div>

          {/* Host controls */}
          {battle.isHost && (
            <div className="flex justify-center">
              <Button className="interactive-press cursor-pointer rounded-xl" onClick={() => void onAdvance()}>
                {battle.questionIndex + 1 >= battle.totalQuestions
                  ? t("groups:battles.finish", { defaultValue: "Finish battle" })
                  : t("groups:hub.nextQuestion", { defaultValue: "Next question →" })}
              </Button>
            </div>
          )}

          {/* Live leaderboard */}
          {battle.participants.length > 0 && (
            <div className="glass-soft rounded-2xl p-4">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
                {t("groups:battles.leaderboard", { defaultValue: "Battle leaderboard" })}
              </p>
              <div className="mt-2 flex flex-col gap-1">
                {battle.participants.map((p, i) => (
                  <div
                    key={p.userId}
                    className={cn("flex items-center gap-2 rounded-lg px-2.5 py-1.5", i === 0 && "bg-amber-400/10")}
                  >
                    <span className="font-mono text-[10px] font-bold text-muted-foreground">#{i + 1}</span>
                    <span className="flex-1 truncate type-caption">{p.name}</span>
                    <span className="font-mono text-xs font-bold text-foreground">
                      {p.correctCount}/{battle.totalQuestions}
                    </span>
                    <span className="font-mono text-xs text-amber-300">{p.score}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function BattleCompletedView({ battle }: { battle: CompletedBattleView }) {
  const { t } = useTranslation(["groups"]);
  return (
    <div className="flex flex-col gap-4">
      <div className="glass-soft rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.04] p-5 text-center">
        <CheckCircle2 className="mx-auto size-10 text-emerald-300" />
        <p className="mt-2 type-h2">{t("groups:battles.complete", { defaultValue: "Battle complete 🎉" })}</p>
        <p className="type-caption text-muted-foreground">
          {battle.topicName} · {battle.subjectName}
        </p>
      </div>
      <div className="glass-soft rounded-2xl p-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
          {t("groups:hub.finalLeaderboard", { defaultValue: "final leaderboard" })}
        </p>
        <div className="mt-2 flex flex-col gap-1.5">
          {battle.participants.map((p, i) => (
            <div
              key={p.userId}
              className={cn(
                "flex items-center gap-3 rounded-xl border px-3 py-2.5",
                i === 0 ? "border-amber-400/30 bg-amber-400/10" : "border-border bg-card",
              )}
            >
              <div
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-lg font-mono text-sm font-extrabold",
                  i === 0
                    ? "bg-gradient-to-br from-amber-400/20 to-amber-500/5 text-amber-300"
                    : "bg-white/5 text-muted-foreground",
                )}
              >
                {i === 0 ? <Medal className="size-4 text-amber-300" /> : i + 1}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate type-body font-semibold">{p.name}</p>
                <p className="type-caption text-muted-foreground">
                  {p.correctCount}/{battle.totalQuestions} {t("groups:hub.correct", { defaultValue: "correct" })}
                </p>
              </div>
              <p className="font-mono text-base font-extrabold tabular-nums text-amber-300">{p.score}</p>
            </div>
          ))}
        </div>
      </div>
      {battle.allQuestions && battle.allQuestions.length > 0 && (
        <details className="glass-soft rounded-2xl p-4">
          <summary className="cursor-pointer font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
            {t("groups:hub.reviewQuestions", { defaultValue: "review all questions" })}
          </summary>
          <div className="mt-3 flex flex-col gap-3">
            {battle.allQuestions.map((q, i) => (
              <div key={i} className="rounded-lg border border-border bg-card p-3">
                <p className="type-caption font-bold text-foreground">
                  Q{i + 1}. {q.question}
                </p>
                <div className="mt-1.5 flex flex-col gap-1">
                  {q.options.map((opt, idx) => (
                    <p
                      key={idx}
                      className={cn(
                        "type-caption",
                        idx === q.correctIndex ? "text-emerald-300" : "text-muted-foreground",
                      )}
                    >
                      {String.fromCharCode(65 + idx)}. {opt}
                      {idx === q.correctIndex && " ✓"}
                    </p>
                  ))}
                </div>
                {q.explanation && (
                  <p className="mt-1.5 type-caption text-muted-foreground">
                    <span className="font-bold text-foreground">
                      {t("groups:hub.explanation", { defaultValue: "Explanation" })}:{" "}
                    </span>
                    {q.explanation}
                  </p>
                )}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// TAB: SQUAD BOARD — pinned 4-slot board, owner/admin managed
// ═══════════════════════════════════════════════════════════════════════

function SquadBoard({ groupId, myRole }: { groupId: Id<"studyGroups">; myRole: string }) {
  const friendlyError = useFriendlyError();
  const { t } = useTranslation(["groups"]);
  const board = useQuery(api.squads.getSquadBoard, { groupId });
  const upsert = useMutation(api.squads.upsertBoardSlot);

  const canEdit = myRole === "owner" || myRole === "admin";

  if (!board) {
    return (
      <SectionCard title={t("groups:hub.boardTitle", { defaultValue: "squad board" })} icon={Pin}>
        <SkeletonLine className="h-32 w-full" />
      </SectionCard>
    );
  }

  return (
    <SectionCard
      title={t("groups:hub.boardTitle", { defaultValue: "squad board" })}
      icon={Pin}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <BoardSlotCard
          slot="current_goal"
          icon={<Target className="size-4" />}
          label={t("groups:board.currentGoal", { defaultValue: "Current goal" })}
          item={board.currentGoal}
          canEdit={canEdit}
          onSave={async (content) => {
            try {
              await upsert({ groupId, slot: "current_goal", content });
              toast.success(t("groups:hub.goalUpdated", { defaultValue: "Goal updated." }));
            } catch (e) {
              toast.error(friendlyError(e, t("groups:hub.saveFailed", { defaultValue: "Could not save." })));
            }
          }}
        />
        <BoardSlotCard
          slot="next_session"
          icon={<CalendarIcon className="size-4" />}
          label={t("groups:board.nextSession", { defaultValue: "Next session" })}
          item={board.nextSession}
          canEdit={canEdit}
          onSave={async (content) => {
            try {
              await upsert({
                groupId,
                slot: "next_session",
                content,
                sessionAt: Date.now() + 24 * 60 * 60 * 1000, // default +1d; user can edit text freely
              });
              toast.success(t("groups:hub.sessionUpdated", { defaultValue: "Next session updated." }));
            } catch (e) {
              toast.error(friendlyError(e, t("groups:hub.saveFailed", { defaultValue: "Could not save." })));
            }
          }}
        />
        <BoardSlotCard
          slot="announcement"
          icon={<Sparkles className="size-4" />}
          label={t("groups:board.announcement", { defaultValue: "Announcement" })}
          item={board.announcement}
          canEdit={canEdit}
          onSave={async (content) => {
            try {
              await upsert({ groupId, slot: "announcement", content });
              toast.success(t("groups:hub.announcementPosted", { defaultValue: "Announcement posted." }));
            } catch (e) {
              toast.error(friendlyError(e, t("groups:hub.saveFailed", { defaultValue: "Could not save." })));
            }
          }}
        />
        <BoardSlotCard
          slot="resource"
          icon={<BookOpen className="size-4" />}
          label={t("groups:board.resource", { defaultValue: "Shared resource" })}
          item={board.resource}
          canEdit={canEdit}
          onSave={async (content) => {
            try {
              await upsert({ groupId, slot: "resource", content });
              toast.success(t("groups:hub.resourceLinked", { defaultValue: "Resource linked." }));
            } catch (e) {
              toast.error(friendlyError(e, t("groups:hub.saveFailed", { defaultValue: "Could not save." })));
            }
          }}
        />
      </div>
    </SectionCard>
  );
}

function BoardSlotCard({
  icon,
  label,
  item,
  canEdit,
  onSave,
}: {
  slot: "current_goal" | "next_session" | "announcement" | "resource";
  icon: ReactNode;
  label: string;
  item: { content: string; updatedAt: number } | null;
  canEdit: boolean;
  onSave: (content: string) => Promise<void>;
}) {
  const { t } = useTranslation(["groups"]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item?.content ?? "");

  useEffect(() => {
    setDraft(item?.content ?? "");
  }, [item?.content]);

  const handleSave = async () => {
    await onSave(draft);
    setEditing(false);
  };

  return (
    <div className="glass-soft rounded-2xl border border-border p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
          {icon} {label}
        </p>
        {canEdit && !editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="cursor-pointer font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300 hover:underline"
          >
            {t("groups:board.edit", { defaultValue: "Edit" })}
          </button>
        )}
      </div>
      {!editing ? (
        <p className="mt-2 type-body text-foreground/90">
          {item?.content || <span className="text-muted-foreground/50">—</span>}
        </p>
      ) : (
        <div className="mt-2 flex flex-col gap-2">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={2}
            placeholder={`${t("groups:hub.setLabel", { defaultValue: "Set" })} ${label.toLowerCase()}…`}
            className="rounded-xl bg-white/5"
          />
          <div className="flex gap-1.5">
            <Button size="sm" className="cursor-pointer rounded-lg" onClick={() => void handleSave()}>
              {t("groups:board.save", { defaultValue: "Save" })}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="cursor-pointer rounded-lg bg-white/5"
              onClick={() => {
                setDraft(item?.content ?? "");
                setEditing(false);
              }}
            >
              {t("groups:board.cancel", { defaultValue: "Cancel" })}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// TAB: EXAM PREP — squad-wide EHEEE readiness + AI today's actions
// ═══════════════════════════════════════════════════════════════════════

function SquadExamPrep({ groupId, myRole }: { groupId: Id<"studyGroups">; myRole: string }) {
  const friendlyError = useFriendlyError();
  const { t } = useTranslation(["groups"]);
  const prep = useQuery(api.squads.getSquadExamPrep, { groupId });
  const generate = useAction(api.squads.generateSquadExamPrep);

  const [examDate, setExamDate] = useState("");
  const [generating, setGenerating] = useState(false);

  const canRegenerate = myRole === "owner" || myRole === "admin";

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const dateMs = examDate ? new Date(examDate).getTime() : undefined;
      await generate({
        groupId,
        examName: "EHEEE",
        examDate: dateMs,
      });
      toast.success(t("groups:hub.prepGenerated", { defaultValue: "Squad exam prep generated!" }));
    } catch (error) {
      toast.error(friendlyError(error, t("groups:hub.prepFailed", { defaultValue: "Could not generate." })));
    } finally {
      setGenerating(false);
    }
  };

  let readiness: {
    subjectId: string;
    subjectName: string;
    readinessScore: number;
    status: "red" | "amber" | "yellow" | "green";
    memberCoverage: number;
  }[] = [];
  let plan: {
    todaysActions?: { subject: string; type: string; count: number; rationale: string }[];
    focusTopic?: string;
    rationale?: string;
  } | null = null;
  if (prep?.readinessJson) {
    try {
      readiness = JSON.parse(prep.readinessJson);
    } catch {
      // ignore parse errors
    }
  }
  if (prep?.todaysActionsJson) {
    try {
      plan = JSON.parse(prep.todaysActionsJson);
    } catch {
      // ignore
    }
  }

  const severityMeta: Record<string, { label: string; color: string }> = {
    red: { label: "🔴", color: "border-rose-400/30 bg-rose-400/[0.06] text-rose-300" },
    amber: { label: "🟠", color: "border-orange-400/30 bg-orange-400/[0.06] text-orange-300" },
    yellow: { label: "🟡", color: "border-yellow-400/30 bg-yellow-400/[0.06] text-yellow-300" },
    green: { label: "🟢", color: "border-emerald-400/30 bg-emerald-400/[0.06] text-emerald-300" },
  };

  return (
    <SectionCard
      title={t("groups:hub.examTitle", { defaultValue: "squad exam prep" })}
      icon={GraduationCap}
      actions={
        canRegenerate ? (
          <Button
            size="sm"
            className="interactive-press cursor-pointer rounded-xl"
            onClick={() => void handleGenerate()}
            disabled={generating}
          >
            {generating
              ? t("groups:exam.generating", { defaultValue: "Generating prep plan…" })
              : prep
                ? t("groups:hub.refreshPlan", { defaultValue: "Refresh plan" })
                : t("groups:hub.generatePlan", { defaultValue: "Generate plan" })}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {canRegenerate && (
          <div className="glass-soft rounded-2xl p-4">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
              {t("groups:exam.examDate", { defaultValue: "Exam date (optional)" })}
            </p>
            <Input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="mt-1.5 h-10 rounded-xl bg-white/5"
            />
          </div>
        )}

        {!prep ? (
          <EmptyState
            icon={GraduationCap}
            title={t("groups:hub.noPrep", { defaultValue: "No prep plan yet." })}
            body={
              canRegenerate
                ? t("groups:hub.noPrepHost", {
                    defaultValue: "Generate one to see readiness per subject.",
                  })
                : t("groups:hub.noPrepMember", {
                    defaultValue: "Ask the owner/admin to generate one.",
                  })
            }
          />
        ) : (
          <>
            {/* Readiness per subject */}
            {readiness.length > 0 && (
              <div>
                <p className="px-1 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
                  {t("groups:hub.readinessTitle", { defaultValue: "group readiness per subject" })}
                </p>
                <div className="mt-2 flex flex-col gap-2">
                  {readiness.map((r) => {
                    const meta = severityMeta[r.status] ?? severityMeta.green;
                    return (
                      <div key={r.subjectId} className={cn("rounded-xl border p-3", meta.color)}>
                        <div className="flex items-center justify-between gap-2">
                          <p className="type-body font-bold">
                            {meta.label} {r.subjectName}
                          </p>
                          <p className="font-mono text-lg font-extrabold tabular-nums">{r.readinessScore}%</p>
                        </div>
                        <ProgressBar value={r.readinessScore} className="mt-1.5 h-1.5" />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* AI plan */}
            {plan && (
              <div className="glass-soft rounded-2xl border border-violet-400/15 bg-violet-400/[0.03] p-4">
                <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-violet-300">
                  <Sparkles className="size-3" /> {t("groups:hub.aiPlanToday", { defaultValue: "AI plan for today" })}
                </p>
                {plan.focusTopic && (
                  <p className="mt-2 type-body text-foreground">
                    <span className="font-bold">{t("groups:hub.focusTonight", { defaultValue: "Focus tonight:" })}</span>{" "}
                    {plan.focusTopic}
                  </p>
                )}
                {plan.todaysActions && plan.todaysActions.length > 0 && (
                  <div className="mt-3 flex flex-col gap-1.5">
                    {plan.todaysActions.map((a, i) => (
                      <div key={i} className="rounded-lg border border-border bg-white/[0.02] px-3 py-2">
                        <p className="type-caption font-bold text-foreground">
                          • {a.count}× {a.type.replace("_", " ")} · {a.subject}
                        </p>
                        <p className="mt-0.5 type-caption text-muted-foreground">{a.rationale}</p>
                      </div>
                    ))}
                  </div>
                )}
                {plan.rationale && (
                  <p className="mt-3 text-xs italic text-muted-foreground/80">{plan.rationale}</p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </SectionCard>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// TAB: MEMBERS — roster with role assignment + safety menu
// ═══════════════════════════════════════════════════════════════════════

function SquadMembers({
  groupId,
  members,
  myRole,
}: {
  groupId: Id<"studyGroups">;
  members: GroupMembersView | undefined | null;
  myRole: string;
}) {
  const friendlyError = useFriendlyError();
  const { t } = useTranslation(["groups"]);
  const setRole = useMutation(api.squads.setMemberRole);
  const transferOwnership = useMutation(api.squads.transferOwnership);

  if (!members) {
    return (
      <SectionCard title={t("groups:tabs.members", { defaultValue: "Members" })} icon={Users}>
        <SkeletonLine className="h-32 w-full" />
      </SectionCard>
    );
  }

  const canManageRoles = myRole === "owner" || myRole === "admin";

  return (
    <SectionCard
      title={t("groups:hub.membersTitle", { defaultValue: "members" })}
      icon={Users}
    >
      <div className="flex flex-col gap-1.5">
        {members.members.map((m, i) => (
          <motion.div
            key={m.userId}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25, delay: i * 0.03, ease: "easeOut" }}
            className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5"
          >
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 font-mono text-xs font-extrabold text-amber-300">
              {initialsOf(m.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate type-body font-semibold">
                {m.name}
                {m.isMe && (
                  <Badge className="border-amber-400/30 bg-amber-400/10 text-amber-300">you</Badge>
                )}
                {m.isOwner && <Crown className="size-3 shrink-0 text-amber-300" />}
                <RoleBadge role={m.role} compact />
              </p>
            </div>
            {/* Role assignment menu — visible to owner/admin */}
            {canManageRoles && !m.isOwner && (
              <Select
                value={m.role}
                onValueChange={async (v) => {
                  try {
                    if (v === "owner") {
                      if (
                        window.confirm(
                          t("groups:roles.transferConfirm", {
                            defaultValue: "Transfer ownership to {{name}}? You will become an admin.",
                            name: m.name,
                          }),
                        )
                      ) {
                        await transferOwnership({ groupId, newOwnerId: m.userId });
                        toast.success(t("groups:hub.ownershipTransferred", { defaultValue: "Ownership transferred." }));
                      }
                    } else {
                      await setRole({
                        groupId,
                        userId: m.userId,
                        newRole: v as "admin" | "mentor" | "member",
                      });
                      toast.success(t("groups:hub.roleUpdated", { defaultValue: "Role updated to {{role}}.", role: v }));
                    }
                  } catch (e) {
                    toast.error(friendlyError(e, t("groups:hub.roleFailed", { defaultValue: "Could not update role." })));
                  }
                }}
              >
                <SelectTrigger className="h-7 w-28 rounded-lg bg-white/5 text-[11px] font-bold uppercase">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="owner">{t("groups:roles.transferOwnership", { defaultValue: "Transfer ownership" })}</SelectItem>
                  <SelectItem value="admin">{t("groups:roles.admin", { defaultValue: "Admin" })}</SelectItem>
                  <SelectItem value="mentor">{t("groups:roles.mentor", { defaultValue: "Mentor" })}</SelectItem>
                  <SelectItem value="member">{t("groups:roles.member", { defaultValue: "Member" })}</SelectItem>
                </SelectContent>
              </Select>
            )}
            <ReportBlockMenu targetUserId={m.userId} targetName={m.name} compact disabled={m.isMe} />
          </motion.div>
        ))}
      </div>

      {/* Roles explainer */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <RoleExplainer icon={<Crown className="size-3" />} name={t("groups:roles.owner", { defaultValue: "Owner" })} desc={t("groups:hub.roleOwnerDesc", { defaultValue: "Full control" })} />
        <RoleExplainer icon={<Shield className="size-3" />} name={t("groups:roles.admin", { defaultValue: "Admin" })} desc={t("groups:hub.roleAdminDesc", { defaultValue: "Manage board + roles" })} />
        <RoleExplainer icon={<GraduationCap className="size-3" />} name={t("groups:roles.mentor", { defaultValue: "Mentor" })} desc={t("groups:hub.roleMentorDesc", { defaultValue: "Create challenges, host battles" })} />
        <RoleExplainer icon={<Users className="size-3" />} name={t("groups:roles.member", { defaultValue: "Member" })} desc={t("groups:hub.roleMemberDesc", { defaultValue: "Study, chat, contribute" })} />
      </div>
    </SectionCard>
  );
}

function RoleExplainer({ icon, name, desc }: { icon: ReactNode; name: string; desc: string }) {
  return (
    <div className="glass-soft rounded-lg border border-border p-2.5">
      <p className="flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
        {icon} {name}
      </p>
      <p className="mt-0.5 type-caption text-muted-foreground">{desc}</p>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// TAB: ROOMS — live video rooms for this squad
// ═══════════════════════════════════════════════════════════════════════

function SquadRooms({
  activeRooms,
  liveCount,
  onStartRoom,
  startingRoom,
  navigate,
}: {
  activeRooms: ActiveRoomRow[] | undefined;
  liveCount: number;
  onStartRoom: () => void;
  startingRoom: boolean;
  navigate: (path: string) => void;
}) {
  const { t } = useTranslation(["groups"]);
  return (
    <SectionCard
      title={t("groups:hub.roomsTitle", { defaultValue: "study rooms" })}
      icon={MonitorPlay}
      actions={
        <Button
          className="interactive-press cursor-pointer rounded-xl"
          onClick={onStartRoom}
          disabled={startingRoom}
          size="sm"
        >
          <Video className="size-4" />
          {startingRoom
            ? t("groups:hub.starting", { defaultValue: "Starting…" })
            : t("groups:hub.startARoom", { defaultValue: "Start a room" })}
        </Button>
      }
    >
      {activeRooms === undefined ? (
        <SkeletonLine className="h-16 w-full" />
      ) : activeRooms.length === 0 ? (
        <EmptyState
          icon={MonitorPlay}
          title={t("groups:hub.noRooms", { defaultValue: "No live rooms right now" })}
          body={t("groups:hub.noRoomsBody", {
            defaultValue:
              "Start a room and your squad members will get a notification with a link to join.",
          })}
          action={
            <div className="flex items-center gap-2 rounded-xl border border-border bg-white/[0.03] px-4 py-2.5">
              <CircleDot className="size-3.5 text-muted-foreground/50" />
              <span className="type-mono text-[11px] text-muted-foreground/60">
                {t("groups:hub.roomsPrivacyTip", {
                  defaultValue: "tip: rooms are private to this squad — nothing is public",
                })}
              </span>
            </div>
          }
        />
      ) : (
        <div className="flex flex-col gap-2">
          {activeRooms.map((room, i) => (
            <motion.div
              key={room.roomId}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.06 + i * 0.04, ease: "easeOut" }}
              className="group flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 transition-colors hover:border-primary/30 hover:bg-primary/[0.04]"
            >
              <div className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300">
                <MonitorPlay className="size-4" />
                <span className="absolute -right-0.5 -top-0.5 size-2.5 animate-ping rounded-full border-2 border-background bg-emerald-400" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate type-body font-bold">{room.name}</p>
                <p className="type-caption text-muted-foreground">
                  {room.createdByName} · {room.participantCount}{" "}
                  {t("groups:hub.inRoom", { defaultValue: "in room" })}
                  {room.iAmIn ? ` · ${t("groups:hub.youreHere", { defaultValue: "you're here" })}` : ""}
                </p>
              </div>
              <Button
                size="sm"
                variant={room.iAmIn ? "outline" : "default"}
                className="interactive-press cursor-pointer rounded-xl"
                onClick={() => navigate(`/rooms/${room.roomId}`)}
              >
                {room.iAmIn
                  ? t("groups:hub.rejoin", { defaultValue: "Rejoin" })
                  : t("groups:hub.join", { defaultValue: "Join" })}
                {!room.iAmIn && <ArrowRight className="size-3.5" />}
              </Button>
            </motion.div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
