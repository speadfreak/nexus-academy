// Admin Command OS — Trust · Safety reports (Wave 6 rebuild).
//
// Extracted from the legacy Admin.tsx reports tab with the SAME contract:
//   · api.safety.listReports        (skip-gated on adminAccess)
//   · api.safety.updateReportStatus (same arg shape, same toasts)
// Restyled with cmdos panels + AdminFilterChip; status transitions are the
// legacy ones (open → reviewed → resolved) with no confirmation required
// for non-destructive status moves — identical to the legacy behavior.

import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { useMutation, useQuery } from "convex/react";
import { Flag, Loader2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { SectionHeader, LoadingPanel } from "@/components/admin/cmdos/kit";
import { AdminFilterChip } from "../AdminTable";

type Report = FunctionReturnType<typeof api.safety.listReports>[number];

const REPORT_FILTERS = ["open", "reviewed", "resolved"] as const;

export function ReportsSection({ adminAccess }: { adminAccess: boolean }) {
  const { t } = useTranslation();
  const reports = useQuery(api.safety.listReports, adminAccess ? undefined : "skip");
  const updateReportStatus = useMutation(api.safety.updateReportStatus);
  const [reportFilter, setReportFilter] = useState<(typeof REPORT_FILTERS)[number]>("open");
  const [reportActing, setReportActing] = useState<string | null>(null);

  const handleReportStatus = async (
    reportId: string,
    status: "open" | "reviewed" | "resolved",
  ) => {
    setReportActing(reportId);
    try {
      await updateReportStatus({ reportId: reportId as never, status });
      toast.success(t("admin:reports.marked", { defaultValue: "Report marked {{status}}.", status }));
    } catch {
      toast.error(t("admin:reports.updateFailed", { defaultValue: "Could not update the report." }));
    } finally {
      setReportActing(null);
    }
  };

  const filtered = (reports ?? []).filter((r) => r.status === reportFilter);

  return (
    <div className="cmdos-panel p-5">
      <SectionHeader
        eyebrow={t("admin:reports.eyebrow", { defaultValue: "trust · safety" })}
        title={t("admin:reports.title", { defaultValue: "Safety reports" })}
        description={t("admin:reports.description", {
          defaultValue: "Student reports with enough context to act.",
        })}
        actions={
          <div className="flex gap-1.5">
            {REPORT_FILTERS.map((s) => (
              <AdminFilterChip key={s} active={reportFilter === s} onClick={() => setReportFilter(s)}>
                {s}
              </AdminFilterChip>
            ))}
          </div>
        }
      />
      {reports === undefined ? (
        <LoadingPanel label={t("admin:reports.loading", { defaultValue: "Loading reports" })} className="mt-6" />
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {filtered.length === 0 && (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {t("admin:reports.none", { defaultValue: "No {{status}} reports.", status: reportFilter })}
            </p>
          )}
          {filtered.map((r: Report) => (
            <div key={r._id} className="rounded-xl border border-white/5 bg-white/[0.02] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-rose-400/10 text-rose-300">
                    <Flag className="size-4" />
                  </div>
                  <div>
                    <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-foreground">
                      {r.reported.name}
                      <Badge className="border-rose-400/20 bg-rose-400/10 font-mono text-[9px] uppercase text-rose-300">
                        {r.reason.replace(/_/g, " ")}
                      </Badge>
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                      {r.reported.email ?? t("admin:users.noEmail", { defaultValue: "no email" })} ·{" "}
                      {t("admin:reports.reportedBy", {
                        defaultValue: "reported by {{name}} ({{email}})",
                        name: r.reporter.name,
                        email: r.reporter.email ?? t("admin:users.noEmail", { defaultValue: "no email" }),
                      })}{" "}
                      · {relativeTime(r.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  {r.status === "open" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="cursor-pointer rounded-lg bg-white/[0.04] text-xs"
                      onClick={() => void handleReportStatus(r._id, "reviewed")}
                      disabled={reportActing === r._id}
                    >
                      {reportActing === r._id && <Loader2 className="size-3 animate-spin" />}
                      {t("admin:reports.markReviewed", { defaultValue: "Mark reviewed" })}
                    </Button>
                  )}
                  {r.status !== "resolved" && (
                    <Button
                      size="sm"
                      className="cursor-pointer rounded-lg text-xs"
                      onClick={() => void handleReportStatus(r._id, "resolved")}
                      disabled={reportActing === r._id}
                    >
                      {reportActing === r._id && <Loader2 className="size-3 animate-spin" />}
                      {t("admin:reports.resolve", { defaultValue: "Resolve" })}
                    </Button>
                  )}
                </div>
              </div>
              {r.details && (
                <p className={cn("mt-3 rounded-lg bg-white/[0.03] p-3 text-[13px] leading-relaxed text-muted-foreground")}>
                  &quot;{r.details}&quot;
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {r.room && (
                  <Badge variant="outline" className="gap-1 font-mono text-[9px] text-muted-foreground">
                    room: {r.room.name} ({r.room.status})
                  </Badge>
                )}
                {r.group && (
                  <Badge variant="outline" className="gap-1 font-mono text-[9px] text-muted-foreground">
                    group: {r.group.name}
                  </Badge>
                )}
                {r.reportedGroupMemberships.map((g) => (
                  <Badge key={g.groupId} variant="outline" className="gap-1 font-mono text-[9px] text-muted-foreground">
                    {t("admin:reports.memberOf", { defaultValue: "member of:" })} {g.name}
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
