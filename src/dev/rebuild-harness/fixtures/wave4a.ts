// REBUILD HARNESS — agent fixture fragment (wave 4-a: Squads + LiveKit Room).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
// Shapes mirror the real backend returns AS CONSUMED by the rebuilt pages
// (src/features/community/SquadsHub.tsx + SquadRoom.tsx, rebuilds of
// src/pages/Groups.tsx + src/pages/Room.tsx) — verified against
// src/convex/{studyGroups,squads,rooms,roomsActions,groupChat}.ts.
//
// subjects.getAll / profile.getProfile / subscriptions.* are already
// provided by fixtures/dashboard.ts — NOT redefined here.
// notes.list is already provided by fixtures/wave2b.ts (consumed by the
// Room's note-share picker) — NOT redefined here.
// content.getContent (Room share picker + shared workspace) is provided by
// fixtures/dashboard.ts — NOT redefined here.
//
// LIVEKIT NOTE: the harness CANNOT open a real LiveKit connection. The join
// flow is fixture-driven to the exact pre-connection state the old Room
// shows while minting/awaiting a token: rooms.getRoomById returns an ACTIVE
// room row, the stubbed roomsActions.getJoinToken action resolves
// { success: true } (url/token undefined), so the UI rests on its
// "Connecting… / Joining…" lobby state with the chat + workspace panels
// live — the same non-broken waiting screen the production page shows
// between membership checks and the LiveKit `connect`.
//
// Empty state: getFixture() maps every path below to [] under ?state=empty,
// which drives SquadsHub's "no squads yet" empty screen.

import type { FixtureTable } from "./types";

const now = Date.now();
const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

// Canonical ids — room-1 is the route the harness mounts for squad-room
// (/rooms/room-1), so rooms.getRoomById must resolve for it.
const GROUP_1 = "group-1";
const GROUP_2 = "group-2";
const ROOM_1 = "room-1";

export const wave4aFixtures: FixtureTable = {
  fixtures: {
    // ── studyGroups ──────────────────────────────────────────────────────
    // getMyGroups: rows sorted createdAt desc (see studyGroups.ts:281-291).
    "studyGroups.getMyGroups": [
      {
        groupId: GROUP_1,
        name: "Grade 12 Physics Crew",
        inviteCode: "PHYS7A",
        subjectFocusName: "Physics",
        memberCount: 5,
        role: "owner",
        createdAt: now - 34 * DAY,
      },
      {
        groupId: GROUP_2,
        name: "Math Circle — Integration Grind",
        inviteCode: "MTH3XQ",
        subjectFocusName: "Mathematics",
        memberCount: 3,
        role: "member",
        createdAt: now - 9 * DAY,
      },
    ],
    // getGroupMembers: { members, myRole } — hidden users filtered
    // server-side (studyGroups.ts:402-452).
    "studyGroups.getGroupMembers": {
      members: [
        { userId: "user-1", name: "Abel Tesfaye", role: "owner", joinedAt: now - 34 * DAY, isMe: true, isOwner: true },
        { userId: "user-2", name: "Hanna Girma", role: "admin", joinedAt: now - 33 * DAY, isMe: false, isOwner: false },
        { userId: "user-3", name: "Dawit Mekonnen", role: "mentor", joinedAt: now - 30 * DAY, isMe: false, isOwner: false },
        { userId: "user-4", name: "Selam Bekele", role: "member", joinedAt: now - 21 * DAY, isMe: false, isOwner: false },
        { userId: "user-5", name: "Yonas Tadesse", role: "member", joinedAt: now - 12 * DAY, isMe: false, isOwner: false },
      ],
      myRole: "owner",
    },

    // ── rooms ────────────────────────────────────────────────────────────
    // listActiveRoomsForGroup (rooms.ts:436-473) — one live room so the
    // Rooms tab + hero "live" chip have honest content.
    "rooms.listActiveRoomsForGroup": [
      {
        roomId: ROOM_1,
        name: "Physics Crew evening session",
        createdAt: now - 40 * MINUTE,
        createdByName: "Abel Tesfaye",
        participantCount: 3,
        isCreator: true,
        iAmIn: false,
      },
    ],
    // getRoomById (RoomView, rooms.ts:475-556): status "active" is what
    // gates the join-token effect on the real page — keep it active so the
    // harness reaches the pre-connection lobby exactly like production.
    "rooms.getRoomById": {
      roomId: ROOM_1,
      name: "Physics Crew evening session",
      status: "active",
      createdAt: now - 40 * MINUTE,
      endedAt: null,
      groupId: GROUP_1,
      groupName: "Grade 12 Physics Crew",
      createdBy: "user-1",
      createdByName: "Abel Tesfaye",
      myRole: "owner",
      isCreator: true,
      canEndRoom: true,
      iAmIn: false,
      participants: [
        { userId: "user-1", name: "Abel Tesfaye", isMe: true, isCreator: true },
        { userId: "user-2", name: "Hanna Girma", isMe: false, isCreator: false },
        { userId: "user-3", name: "Dawit Mekonnen", isMe: false, isCreator: false },
      ],
    },
    // getRoomMessages (RoomMessageView[], rooms.ts:251-…) — a few turns so
    // the room chat overlay renders content pre-connection.
    "rooms.getRoomMessages": [
      { _id: "rmsg-1", userId: "user-2", name: "Hanna Girma", content: "Joining in 5 — finishing the circuits summary.", createdAt: now - 32 * MINUTE, isMine: false },
      { _id: "rmsg-2", userId: "user-3", name: "Dawit Mekonnen", content: "I'll share the unit 4 worksheet once we start.", createdAt: now - 25 * MINUTE, isMine: false },
      { _id: "rmsg-3", userId: "user-1", name: "Abel Tesfaye", content: "Perfect. Agenda: Kirchhoff review → 2016 EUEE Q17–Q24.", createdAt: now - 18 * MINUTE, isMine: true },
    ],
    // getRoomSharedItems (SharedItemView[], rooms.ts:369-…) — one linked
    // content item + one shared note.
    "rooms.getRoomSharedItems": [
      {
        _id: "rshare-1",
        itemType: "content",
        itemId: "content-3",
        sharedAt: now - 30 * MINUTE,
        title: "Physics Unit 4: Electromagnetism — Worksheet",
        contentType: "worksheet",
        fileUrl: "https://example.com/phys-u4-ws.pdf",
        subjectName: "Physics",
        grade: 11,
      },
      {
        _id: "rshare-2",
        itemType: "note",
        itemId: "note-2",
        sharedAt: now - 12 * MINUTE,
        title: "note-2",
        content:
          "Electromagnetism unit 4:\n\n- Magnetic flux Φ = B·A·cosθ\n- Faraday: induced EMF = −N·ΔΦ/Δt — Lenz's law always opposes the change.",
      },
    ],

    // ── squads ───────────────────────────────────────────────────────────
    // getSquadDashboard (squads.ts:279-478) — full dashboard for GROUP_1.
    "squads.getSquadDashboard": {
      groupId: GROUP_1,
      groupName: "Grade 12 Physics Crew",
      subjectFocusName: "Physics",
      memberCount: 5,
      myRole: "owner",
      todayMission: { target: 24, achieved: 17, completed: false },
      squadStreakDays: 6,
      avgAccuracy: 78,
      weekHours: 11.5,
      weekXp: 2340,
      activeChallengesCount: 2,
      liveBattleId: null,
      lobbyBattleId: null,
      membersRemaining: 2,
      membersStudied: 3,
      todaysTodo: {
        dueFlashcards: 12,
        calendarEvents: 1,
        calendarTitles: ["Squad study session — electromagnetism"],
      },
      memberStatus: [
        { userId: "user-2", name: "Hanna Girma", role: "admin", studiedToday: true, xpThisWeek: 820 },
        { userId: "user-1", name: "Abel Tesfaye", role: "owner", studiedToday: true, xpThisWeek: 640 },
        { userId: "user-3", name: "Dawit Mekonnen", role: "mentor", studiedToday: true, xpThisWeek: 510 },
        { userId: "user-4", name: "Selam Bekele", role: "member", studiedToday: false, xpThisWeek: 240 },
        { userId: "user-5", name: "Yonas Tadesse", role: "member", studiedToday: false, xpThisWeek: 130 },
      ],
    },
    // getSquadLeaderboard ({ metric, primaryIsXp, rows }) — metric-agnostic
    // (the harness matches by path, not args).
    "squads.getSquadLeaderboard": {
      metric: "xp",
      primaryIsXp: true,
      rows: [
        { userId: "user-2", name: "Hanna Girma", role: "admin", isMe: false, xpThisWeek: 820, streak: 9, hoursThisWeek: 4.5, quizAccuracy: 86, recall: 81, quizAttempts: 5 },
        { userId: "user-1", name: "Abel Tesfaye", role: "owner", isMe: true, xpThisWeek: 640, streak: 6, hoursThisWeek: 3.2, quizAccuracy: 78, recall: 74, quizAttempts: 4 },
        { userId: "user-3", name: "Dawit Mekonnen", role: "mentor", isMe: false, xpThisWeek: 510, streak: 11, hoursThisWeek: 2.8, quizAccuracy: 91, recall: 88, quizAttempts: 3 },
        { userId: "user-4", name: "Selam Bekele", role: "member", isMe: false, xpThisWeek: 240, streak: 3, hoursThisWeek: 1.1, quizAccuracy: 64, recall: 58, quizAttempts: 2 },
        { userId: "user-5", name: "Yonas Tadesse", role: "member", isMe: false, xpThisWeek: 130, streak: 2, hoursThisWeek: 0.6, quizAccuracy: 55, recall: 47, quizAttempts: 1 },
      ],
    },
    // listSquadChallenges (SquadChallengeView[], squads.ts:735-788) — one
    // active, one achieved.
    "squads.listSquadChallenges": [
      {
        challengeId: "sch-1",
        title: "Genetics Grind 🧬",
        type: "flashcards",
        goal: 500,
        unit: "cards",
        subjectName: "Biology",
        topicName: "Genetics",
        rewardXp: 200,
        rewardBadge: null,
        startedAt: now - 3 * DAY,
        endsAt: now + 4 * DAY,
        status: "active",
        achieved: false,
        totalProgress: 342,
        progressPct: 68,
        perMember: [
          { userId: "user-2", name: "Hanna Girma", count: 120 },
          { userId: "user-1", name: "Abel Tesfaye", count: 95 },
          { userId: "user-3", name: "Dawit Mekonnen", count: 74 },
          { userId: "user-4", name: "Selam Bekele", count: 53 },
        ],
      },
      {
        challengeId: "sch-2",
        title: "40 hours together before the mock",
        type: "study_time",
        goal: 40,
        unit: "hours",
        subjectName: "All subjects",
        topicName: null,
        rewardXp: 300,
        rewardBadge: null,
        startedAt: now - 9 * DAY,
        endsAt: now - DAY,
        status: "completed",
        achieved: true,
        totalProgress: 43,
        progressPct: 100,
        perMember: [
          { userId: "user-1", name: "Abel Tesfaye", count: 14 },
          { userId: "user-2", name: "Hanna Girma", count: 12 },
          { userId: "user-3", name: "Dawit Mekonnen", count: 9 },
        ],
      },
    ],
    // getSquadWeaknessRadar — aggregated anonymous counts (never per-member).
    "squads.getSquadWeaknessRadar": [
      { subjectId: "sub-bio", subjectName: "Biology", severity: "red", strugglingCount: 4, avgStrengthPct: 38 },
      { subjectId: "sub-math", subjectName: "Mathematics", severity: "amber", strugglingCount: 2, avgStrengthPct: 61 },
      { subjectId: "sub-phys", subjectName: "Physics", severity: "green", strugglingCount: 1, avgStrengthPct: 82 },
    ],
    // listSquadAIThreads — recent shared sessions.
    "squads.listSquadAIThreads": [
      { threadId: "sth-1", topicName: "Genetics — dihybrid crosses", explanationPreview: "A dihybrid cross tracks two genes at once. The classic 9:3:3:1 ratio only holds when the genes assort independently…", hasMiniQuiz: true, hasFlashcards: true },
      { threadId: "sth-2", topicName: "Integration by substitution", explanationPreview: "Substitution reverses the chain rule: pick u = g(x) so that du = g′(x)dx appears inside the integral…", hasMiniQuiz: true, hasFlashcards: false },
      { threadId: "sth-3", topicName: "Kirchhoff's laws", explanationPreview: "The junction rule is charge conservation: currents into a node sum to zero. The loop rule is energy…", hasMiniQuiz: false, hasFlashcards: true },
    ],
    // getSquadAIThread (skip-gated on the UI side; fixture serves sth-1).
    "squads.getSquadAIThread": {
      threadId: "sth-1",
      topicName: "Genetics — dihybrid crosses",
      explanation:
        "A dihybrid cross tracks TWO genes at once (e.g. seed shape × seed color). When the genes assort independently, the F2 phenotypes land in the classic 9:3:3:1 ratio.\n\nExam trick: for ANY independently assorting cross, multiply the two single-gene probabilities — P(Aa) × P(Bb) style. The EUEE loves 'what fraction is recessive for BOTH' → 1/4 × 1/4 = 1/16.",
      miniQuiz: { count: 5 },
    },
    // getActiveSquadBattle — no lobby/live battle right now (null is the
    // honest shape; squads.ts:1289 returns null when none exist).
    "squads.getActiveSquadBattle": null,
    // getLatestCompletedBattle — completed battle with the full review set
    // so the Battles tab shows the real results screen.
    "squads.getLatestCompletedBattle": {
      battleId: "sb-9",
      groupId: GROUP_1,
      subjectName: "Biology",
      topicName: "Genetics — dihybrid crosses",
      hostedBy: "user-1",
      status: "completed",
      startedAt: now - 2 * DAY,
      endedAt: now - 2 * DAY + 14 * MINUTE,
      questionIndex: 9,
      questionEndsAt: null,
      totalQuestions: 5,
      currentQuestion: null,
      isQuestionDone: false,
      isHost: true,
      isParticipant: true,
      myScore: 380,
      myCorrectCount: 4,
      myAnswers: [0, 2, 1, 3, 1],
      participants: [
        { userId: "user-2", name: "Hanna Girma", score: 460, correctCount: 5, answersCount: 5, joinedAt: now - 2 * DAY },
        { userId: "user-1", name: "Abel Tesfaye", score: 380, correctCount: 4, answersCount: 5, joinedAt: now - 2 * DAY },
        { userId: "user-3", name: "Dawit Mekonnen", score: 300, correctCount: 3, answersCount: 5, joinedAt: now - 2 * DAY },
        { userId: "user-5", name: "Yonas Tadesse", score: 140, correctCount: 1, answersCount: 5, joinedAt: now - 2 * DAY },
      ],
      allQuestions: [
        {
          question: "In a AaBb × AaBb cross (independent assortment), what fraction shows BOTH recessive traits?",
          options: ["1/4", "1/8", "1/16", "3/16"],
          correctIndex: 2,
          explanation: "P(aa) = 1/4 and P(bb) = 1/4; independent → multiply → 1/16.",
        },
        {
          question: "Which ratio signals epistasis rather than simple dominance?",
          options: ["9:3:3:1", "12:3:1", "1:1:1:1", "3:1"],
          correctIndex: 1,
          explanation: "A 12:3:1 (or 9:3:4) ratio indicates one gene masking another — epistasis.",
        },
        {
          question: "Linked genes are inherited together more often because they…",
          options: ["are on the same chromosome", "are dominant", "code for the same protein", "replicate first"],
          correctIndex: 0,
          explanation: "Crossing over separates linked genes less often the closer they sit on the same chromosome.",
        },
        {
          question: "A testcross of an Aa individual against aa yields what phenotype ratio?",
          options: ["3:1", "1:1", "9:7", "all dominant"],
          correctIndex: 1,
          explanation: "Aa × aa → half Aa (dominant phenotype), half aa (recessive phenotype).",
        },
        {
          question: "The physical exchange of chromosome segments during meiosis I is called…",
          options: ["independent assortment", "crossing over", "nondisjunction", "translocation"],
          correctIndex: 1,
          explanation: "Crossing over (recombination) happens in prophase I between homologs.",
        },
      ],
    },
    // getSquadBoard — 4 pinned slots (owner/admin managed).
    "squads.getSquadBoard": {
      currentGoal: { content: "Finish the Genetics Grind challenge (342/500 cards) before Friday.", updatedAt: now - 5 * HOUR },
      nextSession: { content: "Thursday 19:00 — live room: 2016 EUEE Physics Q17–Q24 walkthrough.", updatedAt: now - 2 * DAY },
      announcement: { content: "Mock exam registration closes Sunday. Selam + Yonas: submit your telebirr screenshots 🙏", updatedAt: now - 26 * HOUR },
      resource: { content: "Unit 4 Electromagnetism worksheet is pinned in the room workspace — solve Q1–Q6 before the session.", updatedAt: now - 4 * DAY },
    },
    // getSquadExamPrep — readiness + today's actions as JSON blobs (parsed
    // client-side exactly like the old page).
    "squads.getSquadExamPrep": {
      examName: "EHEEE",
      examDate: now + 40 * DAY,
      readinessJson: JSON.stringify([
        { subjectId: "sub-bio", subjectName: "Biology", readinessScore: 41, status: "red", memberCoverage: 0.8 },
        { subjectId: "sub-math", subjectName: "Mathematics", readinessScore: 63, status: "yellow", memberCoverage: 1.0 },
        { subjectId: "sub-phys", subjectName: "Physics", readinessScore: 78, status: "green", memberCoverage: 1.0 },
      ]),
      todaysActionsJson: JSON.stringify({
        focusTopic: "Genetics — dihybrid crosses & epistasis",
        todaysActions: [
          { subject: "Biology", type: "flashcards", count: 20, rationale: "Lowest group readiness (41%) — 4 members are below the memory-strength threshold on genetics." },
          { subject: "Biology", type: "quiz", count: 1, rationale: "One 10-question drill locks in the 9:3:3:1 ratio before tonight's room session." },
          { subject: "Mathematics", type: "mistakes", count: 5, rationale: "Five integration-by-parts mistakes are due for spaced review today." },
        ],
        rationale: "Biology is the weakest squad subject this week; spend the shared session there and drill math mistakes individually.",
      }),
    },

    // ── groupChat ────────────────────────────────────────────────────────
    // getMessages (groupChat.ts:12-57) — consumed by the SHARED
    // GroupChatPanel (props: groupId, groupName, onStartRoom — unchanged).
    // Rows carry the doc fields + resolved userName/isMine + _creationTime.
    "groupChat.getMessages": [
      { _id: "gcm-1", groupId: GROUP_1, userId: "user-2", userName: "Hanna Girma", isMine: false, content: "Does anyone have the 2016 EUEE marking scheme for Q19?", _creationTime: now - 3 * HOUR },
      { _id: "gcm-2", groupId: GROUP_1, userId: "user-3", userName: "Dawit Mekonnen", isMine: false, content: "Yes — I'll bring it to tonight's room. Also found a good analogy for Lenz's law with a magnet falling through a copper pipe 🧲", _creationTime: now - 2.5 * HOUR },
      { _id: "gcm-3", groupId: GROUP_1, userId: "user-1", userName: "Abel Tesfaye", isMine: true, content: "Perfect. I pinned the worksheet on the squad board — solve Q1–Q6 before 19:00.", _creationTime: now - 2 * HOUR },
      { _id: "gcm-4", groupId: GROUP_1, userId: "user-4", userName: "Selam Bekele", isMine: false, content: "On it. Is the session the same link as yesterday's room?", _creationTime: now - 90 * MINUTE },
    ],
  },
};
