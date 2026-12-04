// Admin Command OS — Overview · Executive Command Center (Wave 6 rebuild).
//
// Thin shell around the existing cmdos/CommandCenter reference
// implementation (REUSED, not rewritten — it is the design-system
// exemplar). Contract preserved:
//   · api.adminCenter.getAdminDashboard (skip-gated on adminAccess; the
//     section mounts only when the dashboard tab is active, so the
//     effective gating equals the legacy `adminAccess && tab === "dashboard"`)
//   · api.systemEvents.getSystemHealthSummary stays subscribed at console
//     level (shared with the Terminal tab) and is passed through unchanged.

import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { useQuery } from "convex/react";
import { CommandCenter } from "@/components/admin/cmdos/CommandCenter";
import type { AdminTabId } from "@/components/admin/cmdos/nav";
import { LoadingPanel } from "@/components/admin/cmdos/kit";
import { useTranslation } from "react-i18next";

export type AdminDashboardData = FunctionReturnType<
  typeof api.adminCenter.getAdminDashboard
>;
export type SystemHealthData = FunctionReturnType<
  typeof api.systemEvents.getSystemHealthSummary
>;

export function OverviewSection({
  adminAccess,
  health,
  onNavigate,
}: {
  adminAccess: boolean;
  health: SystemHealthData | undefined;
  onNavigate: (tab: AdminTabId) => void;
}) {
  const { t } = useTranslation();
  const dashboard = useQuery(
    api.adminCenter.getAdminDashboard,
    adminAccess ? undefined : "skip",
  );

  if (dashboard === undefined)
    return <LoadingPanel label={t("admin:overview.loading", { defaultValue: "Preparing the command center" })} />;

  return <CommandCenter dashboard={dashboard} health={health} onNavigate={onNavigate} />;
}
