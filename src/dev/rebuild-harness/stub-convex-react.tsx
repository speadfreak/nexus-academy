// REBUILD HARNESS — stub for `convex/react`.
//
// Same contract as the tutor harness stub: useQuery serves the fixture
// table (see fixtures/index.ts) synchronously; useMutation/useAction
// resolve with flexible canned results. useConvex() exposes a query()
// mirroring the fixtures so imperative callers (use-auth) also resolve.

import { useMemo } from "react";
import { getFixture } from "./fixtures";

export function useQuery(ref: { __path?: string } | null, args?: unknown) {
  const path = ref?.__path;
  // Hooks run UNCONDITIONALLY (Rules of Hooks) — the skip sentinel only
  // decides whether a fixture value is exposed. useMemo re-evaluates when
  // the query or its skip state changes (mirrors Convex re-subscription).
  const skipped = args === "skip";
  const value = useMemo(
    () => (!skipped && path ? getFixture(path, args) : undefined),
    [skipped, path, args],
  );
  return skipped ? undefined : value;
}

export function useMutation(_ref?: unknown) {
  return async (_args?: unknown) => ({ success: true });
}

export function useAction(_ref?: unknown) {
  return async (_args?: unknown) => ({ success: true });
}

// Pass-throughs so any component in the graph that touches these still
// mounts. Nothing in the harness graph opens a real Convex connection.
export class ConvexReactClient {
  constructor(_address?: string) {}
  setAuth(_auth?: unknown) {}
  clearAuth() {}
  close() {}
  // Imperative query mirror — used by use-auth's error-safe user fetch.
  async query(ref?: { __path?: string }, _args?: unknown) {
    return getFixture(ref?.__path ?? "", undefined);
  }
}
export const ConvexProvider = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
export const ConvexAuthProvider = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
export const Authenticated = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
export const Unauthenticated = () => null;
export const AuthLoading = () => null;
export function useConvexAuth() {
  return { isLoading: false, isAuthenticated: true };
}
export function useConvex() {
  return {
    query: async (ref?: { __path?: string }, args?: unknown) =>
      getFixture(ref?.__path ?? "", args),
  };
}
export function useQueries() {
  return {};
}
