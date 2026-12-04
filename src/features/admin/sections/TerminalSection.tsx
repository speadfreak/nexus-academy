// Admin Command OS — Systems · Terminal (Wave 6 rebuild).
//
// Live system event feed + integrations status, extracted from the legacy
// Admin.tsx terminal tab with the SAME contract:
//   · api.systemEvents.getSystemEvents  (skip-gated; filters identical;
//     pagination stays on-demand — "load older" pulls one page via the
//     imperative convex client exactly like the legacy loadOlderEvents;
//     NO polling loop was added)
//   · api.systemEvents.getSystemHealthSummary (subscribed at console level —
//     shared with the dashboard — passed in as a prop)
//   · api.adminCenter.getIntegrationStatus (console level — shared with the
//     Broadcast tab — passed in as a prop)
//   · api.systemEvents.testIntegrationConnection (action, unchanged)

import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { useConvex, useQuery } from "convex/react";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { SectionHeader } from "@/components/admin/cmdos/kit";

type SystemEventsPage =
  | FunctionReturnType<typeof api.systemEvents.getSystemEvents>
  | undefined;

type IntegrationRow = NonNullable<
  FunctionReturnType<typeof api.adminCenter.getIntegrationStatus>
>[number];

export interface TerminalSectionProps {
  adminAccess: boolean;
  health: FunctionReturnType<typeof api.systemEvents.getSystemHealthSummary> | undefined;
  integrations: IntegrationRow[] | undefined;
  integrationResults: Record<string, { ok: boolean; detail: string | null }>;
  testingIntegration: string | null;
  onTestIntegration: (integration: string) => void;
}

type EventRow = {
  _id: string;
  eventType: string;
  source: string;
  status: string;
  userId: string | null;
  metadata: Record<string, unknown> | null;
  durationMs: number | null;
  createdAt: number;
};

function formatEventMeta(m: Record<string, unknown> | null) {
  if (!m) return "";
  return Object.entries(m)
    .filter(([, v]) => typeof v === "string" || typeof v === "number")
    .map(([k, v]) => `${k}=${String(v)}`)
    .join(" ");
}

const EVENT_TYPES = ["api_call", "error", "auth_event", "payment_event", "room_event", "content_event"];

export function TerminalSection({
  adminAccess,
  health,
  integrations,
  integrationResults,
  testingIntegration,
  onTestIntegration,
}: TerminalSectionProps) {
  const { t } = useTranslation();
  const [eventFilter, setEventFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sinceFilter, setSinceFilter] = useState("");
  const [olderEvents, setOlderEvents] = useState<EventRow[]>([]);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // Identical args + gating to the legacy page-level subscription — the
  // section only mounts when the terminal tab is active.
  const systemEvents: SystemEventsPage = useQuery(
    api.systemEvents.getSystemEvents,
    adminAccess
      ? {
          eventType: eventFilter || undefined,
          status: (statusFilter || undefined) as "success" | "error" | undefined,
          since: sinceFilter ? Number(sinceFilter) : undefined,
        }
      : "skip",
  );

  const liveFeed: EventRow[] = Array.isArray(systemEvents)
    ? systemEvents
    : (systemEvents?.events ?? []);
  const liveHasMore =
    !Array.isArray(systemEvents) && (systemEvents?.nextCursor ?? null) !== null;

  const resetOlder = () => {
    setOlderEvents([]);
    setOlderCursor(null);
  };

  // On-demand pagination — the legacy imperative one-shot page load.
  const convexClient = useConvex();
  const loadOlderEvents = async () => {
    if (!adminAccess || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = (await convexClient.query(api.systemEvents.getSystemEvents, {
        eventType: eventFilter || undefined,
        status: (statusFilter || undefined) as "success" | "error" | undefined,
        since: sinceFilter ? Number(sinceFilter) : undefined,
        cursor:
          olderCursor ??
          (Array.isArray(systemEvents)
            ? undefined
            : (systemEvents?.nextCursor ?? undefined)),
        limit: 60,
      })) as { events: EventRow[]; nextCursor: string | null };
      setOlderEvents((p) => [...p, ...page.events]);
      setOlderCursor(page.nextCursor);
    } catch {
      // Keep the live tail working.
    } finally {
      setLoadingOlder(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Health + filters */}
      <div className="cmdos-panel p-5">
        <SectionHeader
          eyebrow={t("admin:terminal.eyebrow", { defaultValue: "systems · live feed" })}
          title={t("admin:terminal.title", { defaultValue: "System terminal" })}
          description={t("admin:terminal.description", {
            defaultValue:
              "Live feed of critical paths — AI, payments, rooms, uploads. Real-time via Convex.",
          })}
          actions={
            <div className="flex flex-wrap gap-1.5">
              <select
                value={eventFilter}
                onChange={(e) => {
                  setEventFilter(e.target.value);
                  resetOlder();
                }}
                aria-label={t("admin:terminal.filterType", { defaultValue: "Filter by event type" })}
                className="h-8 cursor-pointer rounded-lg border border-border bg-white/[0.04] px-2 font-mono text-[10px] text-muted-foreground outline-none"
              >
                <option value="">{t("admin:terminal.allTypes", { defaultValue: "all types" })}</option>
                {EVENT_TYPES.map((ty) => (
                  <option key={ty} value={ty}>{ty}</option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  resetOlder();
                }}
                aria-label={t("admin:terminal.filterStatus", { defaultValue: "Filter by status" })}
                className="h-8 cursor-pointer rounded-lg border border-border bg-white/[0.04] px-2 font-mono text-[10px] text-muted-foreground outline-none"
              >
                <option value="">{t("admin:terminal.allStatuses", { defaultValue: "all statuses" })}</option>
                <option value="success">success</option>
                <option value="error">error</option>
              </select>
              <select
                value={sinceFilter}
                onChange={(e) => {
                  setSinceFilter(e.target.value);
                  resetOlder();
                }}
                aria-label={t("admin:terminal.filterSince", { defaultValue: "Filter by time range" })}
                className="h-8 cursor-pointer rounded-lg border border-border bg-white/[0.04] px-2 font-mono text-[10px] text-muted-foreground outline-none"
              >
                <option value="">{t("admin:terminal.allTime", { defaultValue: "all time" })}</option>
                <option value="86400000">{t("admin:terminal.last24h", { defaultValue: "last 24h" })}</option>
                <option value="604800000">{t("admin:terminal.last7d", { defaultValue: "last 7d" })}</option>
              </select>
            </div>
          }
        />
        {health === undefined ? (
          <div className="mt-4 flex h-14 items-center">
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            <HealthTile label={t("admin:terminal.events24h", { defaultValue: "events 24h" })} value={`${health.last24hCount}`} />
            <HealthTile
              label={t("admin:terminal.errorRate", { defaultValue: "error rate" })}
              value={`${(health.errorRate * 100).toFixed(1)}%`}
              tone={health.errorRate > 0.05 ? "danger" : "ok"}
            />
            <HealthTile
              label={t("admin:terminal.aiLatency", { defaultValue: "AI latency avg" })}
              value={health.avgAiLatencyMs > 0 ? `${health.avgAiLatencyMs}ms` : "—"}
            />
            <HealthTile label={t("admin:terminal.aiCalls", { defaultValue: "AI calls 24h" })} value={`${health.aiCallsLast24h}`} />
            <HealthTile label={t("admin:terminal.activeNow", { defaultValue: "active now" })} value={`${health.activeUsersRightNow}`} tone="gold" />
            <HealthTile
              label={t("admin:terminal.byType", { defaultValue: "by type" })}
              value={health.byType.map((s) => `${s.eventType}:${s.count}`).join(" · ") || "—"}
              small
            />
          </div>
        )}
      </div>

      {/* Feed */}
      <div className="cmdos-panel p-5">
        <div className="overflow-hidden rounded-xl border border-white/5 bg-black/40">
          <div className="flex items-center gap-2 border-b border-white/5 px-3 py-2">
            <span className="size-2 rounded-full bg-rose-400/80" />
            <span className="size-2 rounded-full bg-amber-400/80" />
            <span className="size-2 rounded-full bg-emerald-400/80" />
            <span className="ml-2 font-mono text-[10px] text-muted-foreground">learnyx://system-events --tail -f</span>
            <span className="ml-auto flex items-center gap-1.5 font-mono text-[9px] text-emerald-300">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-300" /> live
            </span>
          </div>
          <div className="max-h-[26rem] overflow-y-auto p-3 font-mono text-[11px] leading-5" data-scroll-contain>
            {systemEvents === undefined ? (
              <div className="flex items-center gap-2 py-6 text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" /> connecting…
              </div>
            ) : liveFeed.length === 0 && olderEvents.length === 0 ? (
              <p className="py-6 text-muted-foreground">
                {t("admin:terminal.noEvents", { defaultValue: "no events yet — actions will stream in as students use the platform" })}
              </p>
            ) : (
              <>
                {[...olderEvents, ...liveFeed].map((e) => (
                  <div key={e._id} className="flex gap-2 border-b border-white/[0.03] py-1.5 last:border-0">
                    <span className="shrink-0 text-muted-foreground/70">{new Date(e.createdAt).toLocaleTimeString([], { hour12: false })}</span>
                    <span className={cn("shrink-0 font-bold", e.status === "error" ? "text-rose-300" : "text-emerald-300")}>
                      {e.status === "error" ? "✖" : "✓"}
                    </span>
                    <span className="shrink-0 text-primary">{e.eventType}</span>
                    <span className="shrink-0 text-amber-200/80">{e.source}</span>
                    {e.durationMs !== null && <span className="shrink-0 text-muted-foreground">{e.durationMs}ms</span>}
                    <span className="truncate text-muted-foreground/80">{formatEventMeta(e.metadata)}</span>
                  </div>
                ))}
              </>
            )}
          </div>
          {(liveHasMore || olderCursor) && (
            <button
              type="button"
              onClick={() => void loadOlderEvents()}
              disabled={loadingOlder}
              className="flex w-full items-center justify-center gap-2 border-t border-white/5 py-2 font-mono text-[10px] text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
            >
              {loadingOlder ? (
                <>
                  <Loader2 className="size-3 animate-spin" /> {t("admin:terminal.loadingOlder", { defaultValue: "loading older…" })}
                </>
              ) : (
                t("admin:terminal.loadOlder", { defaultValue: "⌥ load older events" })
              )}
            </button>
          )}
        </div>
      </div>

      {/* Integrations */}
      <div className="cmdos-panel p-5">
        <SectionHeader
          eyebrow={t("admin:terminal.integrationsEyebrow", { defaultValue: "systems · services" })}
          title={t("admin:terminal.integrationsTitle", { defaultValue: "Integrations" })}
          description={t("admin:terminal.integrationsDescription", {
            defaultValue:
              "Configuration status plus real 24h usage per service. Secrets are never displayed.",
          })}
        />
        <div className="mt-4 flex flex-col gap-2">
          {(integrations ?? []).map((ig) => {
            const tr = integrationResults[ig.id];
            return (
              <div key={ig.id} className="rounded-xl border border-white/5 bg-white/[0.03] px-3.5 py-3">
                <div className="grid items-center gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-lg",
                        ig.configured ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300",
                      )}
                    >
                      {ig.configured ? <CheckCircle2 className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
                    </span>
                    <span className="truncate text-sm font-semibold text-foreground">{ig.label}</span>
                  </div>
                  <span
                    className={cn(
                      "flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wide",
                      ig.configured ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300",
                    )}
                  >
                    {ig.configured
                      ? t("admin:terminal.configured", { defaultValue: "configured" })
                      : t("admin:terminal.keyMissing", { defaultValue: "key missing" })}
                  </span>
                  <div className="flex min-w-0 items-center justify-between gap-3 sm:justify-end">
                    <span className="truncate font-mono text-[10px] text-muted-foreground">
                      {ig.calls24h} {t("admin:terminal.calls", { defaultValue: "calls" })} · {(ig.errorRate * 100).toFixed(0)}% err · {ig.lastUsedAt ? relativeTime(ig.lastUsedAt) : t("admin:terminal.neverUsed", { defaultValue: "never used" })}
                    </span>
                    {(["groq", "telegram", "github"] as string[]).includes(ig.id) && (
                      <button
                        type="button"
                        onClick={() => onTestIntegration(ig.id)}
                        disabled={testingIntegration === ig.id}
                        className="interactive-press inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 font-mono text-[10px] text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {testingIntegration === ig.id ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          <RefreshCw className="size-3" />
                        )}
                        {t("admin:terminal.test", { defaultValue: "Test" })}
                      </button>
                    )}
                  </div>
                </div>
                {tr && (
                  <p className={cn("mt-2 border-t border-white/5 pt-2 font-mono text-[10px]", tr.ok ? "text-emerald-300" : "text-rose-300")}>
                    {tr.detail ?? (tr.ok ? t("admin:terminal.connected", { defaultValue: "connected" }) : t("admin:terminal.failed", { defaultValue: "failed" }))}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function HealthTile({
  label,
  value,
  tone = "default",
  small,
}: {
  label: string;
  value: string;
  tone?: "default" | "ok" | "danger" | "gold";
  small?: boolean;
}) {
  return (
    <div className="rounded-xl bg-white/4 px-3 py-2.5">
      <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 font-mono font-extrabold tabular-nums",
          small ? "truncate text-[10px] font-bold text-muted-foreground" : "text-lg",
          !small && tone === "danger" && "text-rose-300",
          !small && tone === "ok" && "text-emerald-300",
          !small && tone === "gold" && "text-primary",
          !small && tone === "default" && "text-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}
