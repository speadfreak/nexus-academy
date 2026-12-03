// Admin Command OS — Revenue · Finance workspace (Wave 6 rebuild).
//
// Extracted from the legacy Admin.tsx finance tab with the SAME contract:
//   · api.adminCenter.getFinanceOverview (skip-gated on adminAccess; the
//     section mounts only when the finance tab is on screen, so the
//     effective gating is identical to the legacy `adminAccess &&
//     tab === "finance"` subscription)
// Restyle deltas: SectionHeader idiom, sticky admin tables via the shared
// AdminTable primitive (sortable recent-transactions), cmdos panels for
// charts and stat grids. All figures come straight from the query — no
// client-side recomputation beyond the legacy formatting.

import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { useQuery } from "convex/react";
import { AlertTriangle, Megaphone, Send, Timer, Users, Wallet, Zap } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { StatCard2 } from "@/components/admin/StatCard2";
import { ContactGroupPanel } from "@/components/admin/ContactGroupPanel";
import {
  AXIS_COLOR,
  CHART_COLORS,
  ChartCard,
  FinanceHeroBanner,
  GRID_COLOR,
  TOOLTIP_STYLE,
  fmtMoney,
} from "@/components/admin/cmdos/blocks";
import { SectionHeader, LoadingPanel } from "@/components/admin/cmdos/kit";
import { AdminTable, type AdminColumn } from "../AdminTable";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

type FinanceData = FunctionReturnType<typeof api.adminCenter.getFinanceOverview>;

const PAY_STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-400/10 text-amber-300",
  completed: "bg-emerald-400/10 text-emerald-300",
  failed: "bg-rose-400/10 text-rose-300",
};

export function FinanceSection({ adminAccess }: { adminAccess: boolean }) {
  const { t } = useTranslation();
  const finance = useQuery(
    api.adminCenter.getFinanceOverview,
    adminAccess ? undefined : "skip",
  );

  if (finance === undefined)
    return <LoadingPanel label={t("admin:finance.loading", { defaultValue: "Loading finance" })} />;

  return <FinanceWorkspace finance={finance} />;
}

function FinanceWorkspace({ finance }: { finance: FinanceData }) {
  const { t } = useTranslation();

  const txColumns: AdminColumn<FinanceData["recentTransactions"][number]>[] = [
    {
      key: "user",
      header: t("admin:finance.txUser", { defaultValue: "User" }),
      sortable: true,
      sortValue: (p) => (p.userName ?? "Guest").toLowerCase(),
      cell: (p) => (
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-foreground">{p.userName ?? t("admin:finance.guest", { defaultValue: "Guest" })}</p>
          <p className="truncate font-mono text-[10px] text-muted-foreground">{p.userEmail ?? t("admin:users.noEmail", { defaultValue: "no email" })}</p>
        </div>
      ),
    },
    {
      key: "provider",
      header: t("admin:finance.txProvider", { defaultValue: "Provider" }),
      sortable: true,
      sortValue: (p) => p.provider,
      cell: (p) => <span className="font-mono text-[11px] capitalize text-muted-foreground">{p.provider}</span>,
    },
    {
      key: "amount",
      header: t("admin:finance.txAmount", { defaultValue: "Amount" }),
      sortable: true,
      sortValue: (p) => p.amount,
      align: "right",
      cell: (p) => (
        <span className="font-mono text-[11px] tabular-nums text-foreground">
          {p.amount} {p.currency}
        </span>
      ),
    },
    {
      key: "status",
      header: t("admin:finance.txStatus", { defaultValue: "Status" }),
      sortable: true,
      sortValue: (p) => p.status,
      cell: (p) => (
        <Badge className={cn("font-mono text-[10px]", PAY_STATUS_STYLES[p.status])}>{p.status}</Badge>
      ),
    },
    {
      key: "reference",
      header: t("admin:finance.txReference", { defaultValue: "Reference" }),
      hideBelow: "lg",
      cell: (p) => (
        <span className="block max-w-[10rem] truncate font-mono text-[10px] text-muted-foreground">
          {p.providerTransactionId ?? "—"}
        </span>
      ),
    },
    {
      key: "created",
      header: t("admin:finance.txCreated", { defaultValue: "Created" }),
      sortable: true,
      sortValue: (p) => p.createdAt,
      hideBelow: "md",
      cell: (p) => (
        <span className="font-mono text-[10px] text-muted-foreground">{relativeTime(p.createdAt)}</span>
      ),
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SectionHeader
        eyebrow={t("admin:finance.eyebrow", { defaultValue: "revenue · finance" })}
        title={t("admin:finance.title", { defaultValue: "Finance" })}
        description={t("admin:finance.description", {
          defaultValue:
            "Gross revenue, commission cost lines and reconciliation in one live view. Everything updates in real time from completed payments.",
        })}
      />

      <FinanceHeroBanner
        currency={finance.currency}
        revenueTotal={finance.totalEarned}
        revenueThisMonth={finance.thisMonth}
        pendingRevenue={finance.pendingRevenue}
        pendingManualSubmissions={finance.pendingManualSubmissions}
        slaBreached={finance.slaBreachedSubmissions}
        paymentSuccessRate={finance.paymentSuccessRate}
        arpu={finance.arpu}
        estimatedLtv={finance.estimatedLtv}
        revenueChange30d={finance.revenueChangePercent30d}
        revenueByDay={finance.revenueByDay}
        health={finance.health}
      />

      {/* Secondary stats — additional finance metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard2
          label={t("admin:finance.last30", { defaultValue: "last 30 days" })}
          value={finance.last30Days}
          icon={Timer}
          money
          currency={finance.currency}
          sub={t("admin:finance.last30Sub", { defaultValue: "rolling 30-day window" })}
          delta={finance.revenueChangePercent30d}
          deltaSuffix="%"
          accent="default"
        />
        <StatCard2
          label={t("admin:finance.avgPayment", { defaultValue: "avg payment" })}
          value={finance.avgPayment}
          icon={Zap}
          money
          currency={finance.currency}
          sub={`${finance.completedCount} ${t("admin:finance.completed", { defaultValue: "completed" })}`}
          accent="default"
        />
        <StatCard2
          label={t("admin:finance.pendingCount", { defaultValue: "pending count" })}
          value={finance.pendingCount}
          icon={Timer}
          sub={`${finance.pendingCount} ${t("admin:finance.provider", { defaultValue: "provider" })} + ${finance.pendingManualSubmissions} ${t("admin:finance.manual", { defaultValue: "manual" })}`}
          accent={finance.pendingCount + finance.pendingManualSubmissions > 0 ? "warning" : "default"}
        />
        <StatCard2
          label={t("admin:finance.failed", { defaultValue: "failed" })}
          value={finance.failedCount}
          icon={AlertTriangle}
          sub={t("admin:finance.failedSub", { defaultValue: "failed payment attempts" })}
          accent={finance.failedCount > 0 ? "danger" : "default"}
        />
        <StatCard2
          label={t("admin:finance.conversion", { defaultValue: "conversion" })}
          value={Math.round(finance.conversionRate * 1000) / 10}
          icon={Users}
          sub={`${finance.payingUsers} ${t("admin:finance.payingTrial", { defaultValue: "paying / trial" })} · ${Math.round(finance.paymentSuccessRate * 100)}% ${t("admin:finance.success", { defaultValue: "success" })}`}
          accent={finance.conversionRate >= 0.1 ? "success" : "default"}
        />
      </div>

      {/* Affiliate cost lines — gross revenue above stays EXACTLY as it is;
          commissions are shown as a separate cost line (revenue is revenue;
          commissions are what it costs). */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard2
          label={t("admin:finance.commissionsAccrued", { defaultValue: "affiliate commissions accrued" })}
          value={finance.affiliateCommissionsAccrued}
          icon={Megaphone}
          money
          currency={finance.currency}
          sub={t("admin:finance.commissionsAccruedSub", { defaultValue: "owed to promoters (non-void, all time)" })}
          accent="warning"
        />
        <StatCard2
          label={t("admin:finance.commissionsPaid", { defaultValue: "affiliate commissions paid" })}
          value={finance.affiliateCommissionsPaid}
          icon={Send}
          money
          currency={finance.currency}
          sub={t("admin:finance.commissionsPaidSub", { defaultValue: "recorded TeleBirr payouts" })}
          accent="default"
        />
        <StatCard2
          label={t("admin:finance.netAfterCommissions", { defaultValue: "net revenue after commissions" })}
          value={finance.netRevenueAfterCommissions}
          icon={Wallet}
          money
          currency={finance.currency}
          sub={`${t("admin:finance.gross", { defaultValue: "gross" })} ${fmtMoney(finance.totalEarned)} − ${t("admin:finance.accrued", { defaultValue: "accrued" })} ${fmtMoney(finance.affiliateCommissionsAccrued)}`}
          accent={finance.netRevenueAfterCommissions >= 0 ? "success" : "danger"}
        />
      </div>

      {/* Daily revenue + provider breakdown */}
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard
          title={t("admin:finance.chart30", { defaultValue: "revenue · last 30 days" })}
          sub={`${t("admin:finance.chart30Sub", { defaultValue: "Daily completed revenue, in" })} ${finance.currency}`}
          className="lg:col-span-2"
        >
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={finance.revenueByDay} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="finDailyGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: AXIS_COLOR, fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={24}
                />
                <YAxis tick={{ fill: AXIS_COLOR, fontSize: 11 }} axisLine={false} tickLine={false} width={46} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="var(--primary)"
                  strokeWidth={2}
                  fill="url(#finDailyGrad)"
                  name={finance.currency}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
        <ChartCard title={t("admin:finance.byProvider", { defaultValue: "by provider" })} sub={`${finance.currency} ${t("admin:finance.byProviderSub", { defaultValue: "from completed payments" })}`}>
          <div className="flex h-full min-h-48 flex-col justify-center gap-3">
            {finance.revenueByProvider.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {t("admin:finance.noPaymentsYet", { defaultValue: "No completed payments yet." })}
              </p>
            ) : (
              finance.revenueByProvider.map((e, i) => {
                const max = Math.max(1, ...finance.revenueByProvider.map((p) => p.total));
                return (
                  <div key={e.provider}>
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="flex items-center gap-2 capitalize">
                        <span className="size-2.5 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                        {e.provider}
                      </span>
                      <span className="font-bold tabular-nums">{fmtMoney(e.total)} {finance.currency}</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/5">
                      <div className="h-full rounded-full" style={{ width: `${(e.total / max) * 100}%`, background: CHART_COLORS[i % CHART_COLORS.length] }} />
                    </div>
                    <p className="mt-0.5 font-mono text-[9px] text-muted-foreground">
                      {e.count} {t("admin:finance.payments", { defaultValue: "payments" })}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </ChartCard>
      </div>

      {/* 12-month revenue + manual pipeline */}
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard
          title={t("admin:finance.chart12", { defaultValue: "revenue · last 12 months" })}
          sub={`${t("admin:finance.chart12Sub", { defaultValue: "Completed payments in" })} ${finance.currency}`}
          className="lg:col-span-2"
        >
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={finance.revenueByMonth} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="finYearGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-4)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--chart-4)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: AXIS_COLOR, fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis tick={{ fill: AXIS_COLOR, fontSize: 11 }} axisLine={false} tickLine={false} width={46} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area type="monotone" dataKey="revenue" stroke="var(--chart-4)" strokeWidth={2} fill="url(#finYearGrad)" name={finance.currency} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
        <ChartCard title={t("admin:finance.manualPipeline", { defaultValue: "manual submissions" })} sub={t("admin:finance.manualPipelineSub", { defaultValue: "TeleBirr personal transfers pipeline" })}>
          <div className="flex h-full min-h-48 flex-col justify-center gap-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-3">
                <p className="font-mono text-[9px] uppercase tracking-wider text-amber-300/80">{t("admin:finance.pending", { defaultValue: "Pending" })}</p>
                <p className="mt-1 font-mono text-2xl font-bold text-amber-200">{finance.pendingManualSubmissions}</p>
              </div>
              <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3">
                <p className="font-mono text-[9px] uppercase tracking-wider text-emerald-300/80">{t("admin:finance.approved", { defaultValue: "Approved" })}</p>
                <p className="mt-1 font-mono text-2xl font-bold text-emerald-200">{finance.approvedManualSubmissions}</p>
              </div>
              <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-3">
                <p className="font-mono text-[9px] uppercase tracking-wider text-rose-300/80">{t("admin:finance.rejected", { defaultValue: "Rejected" })}</p>
                <p className="mt-1 font-mono text-2xl font-bold text-rose-200">{finance.rejectedManualSubmissions}</p>
              </div>
              <div className="rounded-xl border border-rose-400/30 bg-rose-400/[0.08] p-3">
                <p className="font-mono text-[9px] uppercase tracking-wider text-rose-300/80">{t("admin:finance.slaBreached", { defaultValue: "SLA breached" })}</p>
                <p className="mt-1 font-mono text-2xl font-bold text-rose-200">{finance.slaBreachedSubmissions}</p>
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground/70">
              {t("admin:finance.pipelineNote", {
                defaultValue:
                  "Pending submissions are reviewed in the Payments tab. SLA-breached items should be addressed first.",
              })}
            </p>
          </div>
        </ChartCard>
      </div>

      {/* Recent transactions — now the shared sortable admin table */}
      <div className="cmdos-panel p-5">
        <SectionHeader
          title={t("admin:finance.recentTx", { defaultValue: "Recent transactions" })}
          description={t("admin:finance.recentTxSub", { defaultValue: "The latest payment attempts for reconciliation." })}
        />
        <div className="mt-4">
          <AdminTable<FinanceData["recentTransactions"][number]>
            columns={txColumns}
            rows={finance.recentTransactions}
            rowKey={(p) => p._id}
            pageSize={0}
            initialSort={{ key: "created", dir: "desc" }}
            emptyTitle={t("admin:finance.noPaymentsYet", { defaultValue: "No payments yet." })}
          />
        </div>
      </div>

      {/* Contact Group admin panel — manage where student contact-form
          messages are delivered (unchanged component, unchanged contract) */}
      <ContactGroupPanel />
    </div>
  );
}
