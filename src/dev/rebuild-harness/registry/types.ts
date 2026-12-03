// REBUILD HARNESS — shared registry types (no import cycles).

import type { ComponentType } from "react";

export type PageEntry = {
  /** Canonical route the page mounts at inside the harness router. */
  path: string;
  /** Human title for the chooser + screenshot filenames. */
  title: string;
  /** Lazy loader for the NEW page component. */
  load: () => Promise<{ default: ComponentType }>;
};
