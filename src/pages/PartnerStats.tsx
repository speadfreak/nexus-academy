// PartnerStats — /partner/:secretToken
//
// The promoter-facing stats page. NO LOGIN — gated by the promoter's
// unguessable secret token (32+ hex chars, regenerable by the admin).
// REBUILT in frontend-rebuild round 2: restyled onto the MERIDIAN token
// system (bg-background, glass panels, Fraunces display name, token-based
// chart colors) so it reads correctly in BOTH themes — previously it was
// a hardcoded dark-only surface.
//
// PRIVACY (absolute): everything on this page is AGGREGATE. The public
// query returns only the promoter's own numbers — never a referred
// student's name, email, or any identifying detail, including in API
// responses. Many referred students are minors; the published Privacy
// Policy forbids sharing student data with third parties.
//
// BEHAVIOR CONTRACT (unchanged — token gating + data calls preserved
// exactly):
//   • useQuery(api.affiliates.getPartnerStats, { token }) — same call,
//     same args.
//   • While resolving: quiet blank — never a hint about validity.
//   • Unknown token (null) renders the generic NotFound (lazy) with NO
//     hint about token validity (the page doesn't exist, as far as anyone
//     can tell).
//   • Works even when the program is paused/disabled — shows a calm
//     notice that new referrals are currently paused; earnings and
//     payout history remain visible.
//   • "How it works" states the hold window honestly — no promises about
//     official exam outcomes, no fake urgency, no fabricated numbers.

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useParams } from "react-router";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BadgeCheck,
  Check,
  Copy,
  Eye,
  PauseCircle,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";

// ── Formatting helpers (preserved verbatim) ─────────────────────────────

function money(n: number): string {
  return Math.round(n * 100) / 100 >= 1000
    ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n)
    : String(Math.round(n * 100) / 100);
}

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ── Recharts theming — CSS variables so the chart follows the theme ────
const AXIS_COLOR = "var(--muted-foreground)";
const GRID_COLOR = "var(--border)";
const TOOLTIP_STYLE: React.CSSProperties = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  color: "var(--popover-foreground)",
  fontSize: 11,
  fontFamily: "JetBrains Mono, monospace",
};

// Invalid token → the REAL generic NotFound page (lazy). Identical to any
// random 404 — no hint that a partner page exists at this URL.
const LazyNotFound = lazy(() => import("@/pages/NotFound"));
function GenericNotFound() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <LazyNotFound />
    </Suspense>
  );
}

export default function PartnerStats() {
  const { secretToken } = useParams<{ secretToken: string }>();
  // CONTRACT: same token-gated public query — unchanged.
  const stats = useQuery(api.affiliates.getPartnerStats, {
    token: secretToken ?? "",
  });
  const [copied, setCopied] = useState(false);

  const { t } = useTranslation(["pages"]);
  const tx = (key: string, defaultValue: string) =>
    t(`pages:partner.${key}`, { defaultValue }) as string;

  // While resolving: quiet blank — never a hint about validity.
  if (stats === undefined) {
    return <div className="min-h-dvh bg-background" aria-hidden="true" />;
  }
  // Unknown token → the generic NotFound. No "invalid token" message.
  if (stats === null) {
    return <GenericNotFound />;
  }

  const link = `${window.location.origin}/${stats.code}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable — the link is visible regardless
    }
  };

  const paused = !stats.programEnabled || stats.status !== "active";

  return (
    <div className="relative min-h-dvh bg-background text-foreground">
      {/* Ambient field — Meskel lattice + one gold orb, painted once */}
      <div aria-hidden className="pattern-meskel grain pointer-events-none fixed inset-0 overflow-hidden">
        <div className="aurora-orb aurora-orb-4" />
      </div>

      <div className="relative mx-auto w-full max-w-xl px-4 pb-16 pt-10 sm:pt-14">
        {/* ── Header ── */}
        <header className="text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-amber-400/25 bg-amber-400/10 shadow-[0_0_32px_-8px_rgb(251_191_36/0.4)]">
            <img src="/logo.svg" alt="" className="size-8 rounded-lg" />
          </div>
          <h1 className="hero-display mt-4 text-2xl tracking-tight sm:text-3xl">
            {stats.displayName}
          </h1>
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/[0.07] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300">
            <BadgeCheck className="size-3.5" aria-hidden /> {tx("partnerBadge", "Learnyx partner")}
          </p>
          {stats.welcomeMessage ? (
            <p className="hero-display mx-auto mt-4 max-w-sm text-lg italic leading-relaxed text-foreground/80">
              “{stats.welcomeMessage}”
            </p>
          ) : null}
        </header>

        {/* ── Paused notice (calm, honest — copy preserved) ── */}
        {paused && (
          <div className="glass-panel mt-6 flex items-start gap-2.5 rounded-xl px-4 py-3">
            <PauseCircle className="mt-0.5 size-4 shrink-0 text-amber-300/80" aria-hidden />
            <p className="text-xs leading-5 text-muted-foreground">
              {tx(
                "pausedNotice",
                "New referrals are currently paused. Your existing earnings and payout history remain fully visible below — nothing is lost.",
              )}
            </p>
          </div>
        )}

        {/* ── Their link + copy ── */}
        <section className="glass-panel mt-6 rounded-2xl border-amber-400/25 p-4">
          <p className="type-caption font-bold uppercase tracking-[0.18em] text-amber-300">
            {tx("yourLink", "your link")}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg border border-border bg-muted/50 px-3 py-2.5 font-mono text-[13px] text-foreground">
              {link}
            </code>
            <button
              type="button"
              onClick={copy}
              className="interactive-press flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2.5 text-xs font-bold text-primary-foreground transition-[filter] hover:brightness-110"
            >
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied ? tx("copied", "Copied") : tx("copy", "Copy")}
            </button>
          </div>
        </section>

        {/* ── Funnel stats ── */}
        <section className="mt-5 grid grid-cols-3 gap-2.5">
          <FunnelCard icon={<Eye className="size-4" aria-hidden />} label={tx("visits", "Visits")} value={money(stats.totals.visits)} />
          <FunnelCard icon={<UserPlus className="size-4" aria-hidden />} label={tx("signups", "Signups")} value={money(stats.totals.signups)} />
          <FunnelCard
            icon={<Users className="size-4" aria-hidden />}
            label={tx("paying", "Paying")}
            value={money(stats.totals.payingUsers)}
          />
        </section>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          {money(Math.round(stats.totals.conversion * 1000) / 10)}% {tx("conversionNote", "of visits became paying students")}
        </p>

        {/* ── Earnings ── */}
        <section className="glass-panel mt-5 rounded-2xl p-4">
          <div className="flex items-center gap-2">
            <Wallet className="size-4 text-amber-300" aria-hidden />
            <h2 className="text-sm font-bold">{tx("earnings", "Earnings")}</h2>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            <MoneyTile label={tx("pending", "Pending")} value={stats.totals.pendingEtb} hint={tx("pendingHint", "in the hold window")} />
            <MoneyTile label={tx("payable", "Payable")} value={stats.totals.payableEtb} hint={tx("payableHint", "ready to be paid")} accent />
            <MoneyTile label={tx("paid", "Paid")} value={stats.totals.paidEtb} hint={tx("paidHint", "sent via TeleBirr")} />
          </div>
          <p className="mt-3 text-[11px] leading-5 text-muted-foreground">
            {tx("lifetimeEarned", "Lifetime earned")} {money(stats.totals.lifetimeEarnedEtb)} ETB · {tx("paidOut", "paid out")}{" "}
            {money(stats.totals.paidOutEtb)} ETB · {tx("runningBalance", "running balance")}{" "}
            <span className={stats.totals.balanceEtb < 0 ? "text-rose-300" : "text-emerald-300"}>
              {money(stats.totals.balanceEtb)} ETB
            </span>
          </p>
        </section>

        {/* ── 30-day chart ── */}
        <section className="glass-panel mt-5 rounded-2xl p-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="size-4 text-amber-300" aria-hidden />
            <h2 className="text-sm font-bold">{tx("last30", "Last 30 days")}</h2>
          </div>
          <div className="mt-3 h-40">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.days} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="partnerVisits" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="partnerSignups" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: AXIS_COLOR, fontSize: 9 }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={28}
                />
                <YAxis tick={{ fill: AXIS_COLOR, fontSize: 9 }} axisLine={false} tickLine={false} width={30} allowDecimals={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area type="monotone" dataKey="visits" stroke="var(--chart-1)" strokeWidth={2} fill="url(#partnerVisits)" name={tx("visits", "Visits")} />
                <Area type="monotone" dataKey="signups" stroke="var(--chart-2)" strokeWidth={2} fill="url(#partnerSignups)" name={tx("signups", "Signups")} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* ── Per-campaign ── */}
        {stats.campaigns.length > 0 && (
          <section className="glass-panel mt-5 rounded-2xl p-4">
            <h2 className="text-sm font-bold">{tx("campaigns", "Campaign performance")}</h2>
            <div className="mt-3 space-y-2.5">
              {stats.campaigns.slice(0, 8).map((c) => {
                const max = Math.max(1, ...stats.campaigns.map((x) => x.visits));
                return (
                  <div key={c.campaign}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="min-w-0 truncate font-medium text-foreground/90">{c.campaign}</span>
                      <span className="ml-2 shrink-0 font-mono text-muted-foreground">
                        {c.visits} {tx("visitsShort", "visits")} · {c.signups} {tx("signupsShort", "signups")}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-amber-400"
                        style={{ width: `${(c.visits / max) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ── Payout history ── */}
        <section className="glass-panel mt-5 rounded-2xl p-4">
          <h2 className="text-sm font-bold">{tx("payouts", "Payout history")}</h2>
          {stats.payouts.length === 0 ? (
            <p className="mt-3 text-xs text-muted-foreground">
              {t(
                "pages:partner.noPayoutsYet",
                {
                  defaultValue:
                    "No payouts yet. Once your payable balance reaches {{min}} ETB, the platform sends your TeleBirr payment and it appears here.",
                  min: money(stats.howItWorks.minPayoutEtb),
                },
              )}
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-border/60">
              {stats.payouts.map((p, i) => (
                <li key={i} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-emerald-300">+{money(p.amountEtb)} ETB</p>
                    <p className="text-[10px] text-muted-foreground">
                      {fmtDate(p.paidAt)} · {p.method}
                    </p>
                  </div>
                  <span className="rounded-full border border-emerald-400/25 bg-emerald-400/[0.08] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                    {tx("sent", "sent")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ── How it works (honest — copy preserved) ── */}
        <section className="glass-panel mt-5 rounded-2xl p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-amber-300" aria-hidden />
            <h2 className="text-sm font-bold">{tx("howItWorks", "How it works")}</h2>
          </div>
          <ul className="mt-3 space-y-2 text-[11px] leading-5 text-muted-foreground">
            <li>• Share your link. When someone signs up through it, they're yours.</li>
            <li>
              • When they actually pay, you earn a commission — tracked to the
              birr, based only on real approved payments.
            </li>
            <li>
              • Every commission waits <b className="text-foreground">{stats.howItWorks.holdHours} {tx("hours", "hours")}</b>{" "}
              after the payment clears (the refund window) before becoming
              payable. That protects both sides.
            </li>
            <li>
              • Once your payable balance is at least{" "}
              <b className="text-foreground">{money(stats.howItWorks.minPayoutEtb)} ETB</b>, the platform
              pays you via TeleBirr and records it here.
            </li>
            <li>• Student identities are never shown here — only totals. Privacy is absolute.</li>
          </ul>
        </section>

        <p className="mt-8 text-center text-[10px] text-muted-foreground/60">
          Learnyx Academy ET 🇪🇹 — The exam room shouldn't be a surprise.
        </p>
      </div>
    </div>
  );
}

function FunnelCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="glass-panel rounded-2xl p-3 text-center">
      <div className="mx-auto flex size-8 items-center justify-center rounded-lg bg-amber-400/10 text-amber-300">
        {icon}
      </div>
      <p className="mt-1.5 text-lg font-extrabold tabular-nums leading-none">{value}</p>
      <p className="type-caption mt-1 font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
    </div>
  );
}

function MoneyTile({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: number;
  hint: string;
  accent?: boolean;
}) {
  return (
    <div
      className={
        accent
          ? "rounded-xl border border-amber-400/30 bg-amber-400/[0.08] p-2.5 text-center"
          : "rounded-xl border border-border bg-muted/40 p-2.5 text-center"
      }
    >
      <p className="type-caption font-bold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className={accent ? "mt-0.5 text-base font-extrabold tabular-nums text-amber-300" : "mt-0.5 text-base font-extrabold tabular-nums"}>
        {money(value)}
      </p>
      <p className="text-[9px] text-muted-foreground/80">{hint}</p>
    </div>
  );
}
