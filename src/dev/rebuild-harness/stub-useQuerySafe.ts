// REBUILD HARNESS — stub for `@/hooks/useQuerySafe`.
//
// useQuerySafe is a watch-based hook; on the stub client there is no
// websocket layer, so we mirror the fixture table synchronously exactly
// like the useQuery stub does. Pages that rely on useQuerySafe (Tutor
// queue, Admin AI health) render their loaded states in the harness.

import { useMemo } from "react";
import { getFixture } from "./fixtures";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useQuerySafe(funcRef: any, args?: unknown): any {
  const path = funcRef?.__path;
  const skipped = args === "skip";
  return useMemo(
    () => (!skipped && path ? getFixture(path, args) : undefined),
    [skipped, path, args],
  );
}
