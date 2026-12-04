// REBUILD HARNESS — page registry.
// One fragment per rebuild agent; fragments never share files.

import { wave1Pages } from "./wave1";
import { wave2Pages } from "./wave2";
import { wave2bPages } from "./wave2b";
import { wave3aPages } from "./wave3a";
import { wave3bPages } from "./wave3b";
import { wave3cPages } from "./wave3c";
import { wave4aPages } from "./wave4a";
import { wave4bPages } from "./wave4b";
import { wave4cPages } from "./wave4c";
import { wave5Pages } from "./wave5";
import { wave6aPages } from "./wave6a";
import { wave6bPages } from "./wave6b";

import type { PageEntry } from "./types";

export const PAGES: Record<string, PageEntry> = {
  ...wave1Pages,
  ...wave2Pages,
  ...wave2bPages,
  ...wave3aPages,
  ...wave3bPages,
  ...wave3cPages,
  ...wave4aPages,
  ...wave4bPages,
  ...wave4cPages,
  ...wave5Pages,
  ...wave6aPages,
  ...wave6bPages,
};
