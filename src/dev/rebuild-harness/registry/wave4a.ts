// REBUILD HARNESS — agent fragment (wave 4-a: Squads + LiveKit Room).
// Owned by exactly one rebuild agent — no shared-file conflicts.
//
// squads     → src/features/community/SquadsHub.tsx  (rebuild of pages/Groups.tsx)
// squad-room → src/features/community/SquadRoom.tsx (rebuild of pages/Room.tsx)
//              Mounted at /rooms/room-1 — "room-1" is the ACTIVE room row in
//              fixtures/wave4a.ts, so the harness shows the room's real
//              pre-connection lobby state (LiveKit itself cannot connect in
//              the sandbox — the fixture-driven join flow rests on the same
//              "Connecting… / Joining…" screen production shows while the
//              server mints the join token).

import type { PageEntry } from "./types";

export const wave4aPages: Record<string, PageEntry> = {
  squads: {
    path: "/groups",
    title: "Squads hub",
    load: () => import("@/features/community/SquadsHub"),
  },
  "squad-room": {
    path: "/rooms/room-1",
    title: "Squad live room",
    load: () => import("@/features/community/SquadRoom"),
  },
};
