// REBUILD HARNESS — fixture table contract.
//
// Each fixture module exports { fixtures } where keys are Convex
// "module:function" paths and values mirror the real backend return
// shapes (as consumed by the pages — see docs/REBUILD_INVENTORY.md §2).

export type FixtureTable = {
  fixtures: Record<string, unknown>;
};

declare global {
  interface Window {
    /** Set by the harness main.tsx from ?state= — drives empty/loading states. */
    __REBUILD_STATE__: "default" | "empty" | "loading" | undefined;
  }
}
