// Learnyx Command OS — Admin page (Wave 6 shell rebuild).
//
// REBUILT: the console chrome + shared table primitives + the highest-
// traffic workspaces (Command Center wrapper, Users, Keys + language
// master toggle, Finance, Terminal, Broadcast, Reports, System).
// REUSED UNCHANGED: every functional section under src/components/admin/**
// (payment reviews, schools, affiliates, fraud, marketing, testimonials,
// subscriptions, admins, audit log, coverage, topics, AI health, exam
// engine, matric vault, contact-group panel).
//
// CONTRACT PRESERVATION — this file is the single source of truth for:
//   · tab routing: every legacy ?tab= ID keeps working (setTab writes
//     ?tab=<id>, dashboard stays clean); cross-section jump links still
//     speak the `admin:navigate-tab` CustomEvent protocol.
//   · gating: the in-page gate is useAppBootstrap().adminInfo (isAdmin /
//     role) exactly as before; every admin query is skip-gated on
//     adminAccess, and adminOnly sections stay hidden from moderators via
//     the shared nav registry (visibleGroups(role)). Server-side checks
//     are untouched (no backend changes).
//   · identity effects: getCurrentAdminInfo, promoteSelfIfBootstrap,
//     enforceCanonicalAdmins — same subscriptions, same triggers.
//   · shell queues: manualPayments.getPendingCount +
//     schools.adminListSeatSubmissions({status:"pending"}) are the only
//     always-on reads; every workspace subscribes when its tab mounts.
//     No polling loops introduced.
//   · destructive actions keep explicit user confirmation.

import { api } from "@/convex/_generated/api";
import { useAppBootstrap } from "@/components/AppBootstrap";
import { useAction, useMutation, useQuery } from "convex/react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Loader2, Lock, ShieldCheck } from "lucide-react";
import { useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { SectionErrorBoundary } from "./SectionErrorBoundary";
import { Button } from "@/components/ui/button";
import { AdminConsoleShell } from "./AdminConsoleShell";
import type { ShellNotification } from "./AdminConsoleShell";
import type { AdminTabId } from "@/components/admin/cmdos/nav";
import { ALL_SECTIONS } from "@/components/admin/cmdos/nav";
import { SkeletonRows } from "@/components/admin/cmdos/kit";
import { AdminAdminsSection } from "@/components/admin/AdminAdminsSection";
import { AdminAuditLogSection } from "@/components/admin/AdminAuditLogSection";
import { AdminFraudSection } from "@/components/admin/AdminFraudSection";
import { AdminCoverageSection } from "@/components/admin/AdminCoverageSection";
import { AdminTestimonialsSection } from "@/components/admin/AdminTestimonialsSection";
import { AdminTopicsSection } from "@/components/admin/AdminTopicsSection";
import { OverviewSection } from "./sections/OverviewSection";
import { UsersSection } from "./sections/UsersSection";
import { KeysSection } from "./sections/KeysSection";
import { FinanceSection } from "./sections/FinanceSection";
import { TerminalSection } from "./sections/TerminalSection";
import { BroadcastSection } from "./sections/BroadcastSection";
import { ReportsSection } from "./sections/ReportsSection";
import { SystemSection } from "./sections/SystemSection";

/* Heavy workspaces load on demand — keeps the /admin route chunk light
   (same lazy map as the legacy page). */
const AdminAiHealthSection = lazy(() =>
  import("@/components/admin/AdminAiHealthSection").then((m) => ({ default: m.AdminAiHealthSection })),
);
const AdminContentSection = lazy(() =>
  import("@/components/admin/AdminContentSection").then((m) => ({ default: m.AdminContentSection })),
);
const AdminSchoolsSection = lazy(() =>
  import("@/components/admin/AdminSchoolsSection").then((m) => ({ default: m.AdminSchoolsSection })),
);
const AdminAffiliatesSection = lazy(() =>
  import("@/components/admin/AdminAffiliatesSection").then((m) => ({ default: m.AdminAffiliatesSection })),
);
const AdminSubscriptionsSection = lazy(() =>
  import("@/components/admin/AdminSubscriptionsSection").then((m) => ({ default: m.AdminSubscriptionsSection })),
);
const AdminMarketingSection = lazy(() =>
  import("@/components/admin/AdminMarketingSection").then((m) => ({ default: m.AdminMarketingSection })),
);
const PaymentReviewsSection = lazy(() =>
  import("@/components/admin/PaymentReviewsSection").then((m) => ({ default: m.PaymentReviewsSection })),
);
const ExamEngineAdmin = lazy(() =>
  import("@/components/admin/ExamEngineAdmin").then((m) => ({ default: m.ExamEngineAdmin })),
);
const MatricAdmin = lazy(() =>
  import("@/components/admin/MatricAdmin").then((m) => ({ default: m.MatricAdmin })),
);

function SectionFallback() {
  return (
    <div className="cmdos-panel p-5">
      <SkeletonRows rows={5} />
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   ADMIN CONSOLE
   ══════════════════════════════════════════════════════════════════════ */

export default function AdminConsole() {
  const { t } = useTranslation();
  const { adminInfo: isAdmin } = useAppBootstrap(); // shared subscription (AppBootstrap)
  const adminIdentity = useQuery(api.admin.getCurrentAdminInfo);
  const promoteSelf = useMutation(api.admin.promoteSelfIfBootstrap);
  const enforceCanonical = useMutation(api.admin.enforceCanonicalAdmins);
  const canonicalEnforcedRef = useRef(false);

  // Canonical ownership sweep (idempotent, once per session) — unchanged
  // from the legacy page: the platform owner's email is pinned in
  // convex/canonicalAdmin.ts; one mutation promotes them to super_admin,
  // demotes other elevated accounts and writes one audit entry.
  useEffect(() => {
    if (!adminIdentity?.isCanonical || canonicalEnforcedRef.current) return;
    canonicalEnforcedRef.current = true;
    void enforceCanonical().catch(() => {
      // Never block the workspace on the sweep; it retries next visit.
      canonicalEnforcedRef.current = false;
    });
  }, [adminIdentity?.isCanonical, enforceCanonical]);

  // Persist the owner's super_admin role if it isn't written yet —
  // unchanged from the legacy page.
  useEffect(() => {
    if (isAdmin?.isAdmin && !isAdmin.role) {
      void promoteSelf();
    }
  }, [isAdmin?.isAdmin, isAdmin?.role, promoteSelf]);

  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get("tab") ?? "dashboard") as AdminTabId;
  const setTab = (id: AdminTabId) =>
    setSearchParams(id === "dashboard" ? {} : { tab: id });

  // Cross-section jump links (e.g. the Schools console's feature-toggle
  // chip deep-links to the Keys tab) — protocol unchanged.
  useEffect(() => {
    const onNavigate = (e: Event) => {
      const target = (e as CustomEvent<string>).detail;
      if (typeof target === "string" && ALL_SECTIONS.some((tn) => tn.id === target)) {
        setTab(target as AdminTabId);
      }
    };
    window.addEventListener("admin:navigate-tab", onNavigate);
    return () => window.removeEventListener("admin:navigate-tab", onNavigate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setSearchParams]);

  const adminAccess = isAdmin?.isAdmin ?? false;

  /* ── Subscriptions — one per active workspace, not one per tab. ──
     The shell-level queues below are the only always-on reads; everything
     else subscribes when its tab is on screen (inside the section
     components, with identical skip gating). Convex dedupes identical
     subscriptions, so sections re-subscribing the same query cost nothing. */

  /* Shell notification queues — real operational signals only. */
  const pendingPayments = useQuery(
    api.manualPayments.getPendingCount,
    adminAccess ? undefined : "skip",
  );
  const pendingSeatSubmissions = useQuery(
    api.schools.adminListSeatSubmissions,
    adminAccess ? { status: "pending" as const } : "skip",
  );

  /* Integrations status — shared by Terminal + Broadcast (identical
     gating expression to the legacy page). */
  const integrations = useQuery(
    api.adminCenter.getIntegrationStatus,
    adminAccess && (tab === "terminal" || tab === "broadcast") ? undefined : "skip",
  );

  /* System health — shared by Command Center + Terminal (identical
     gating expression to the legacy page). */
  const health = useQuery(
    api.systemEvents.getSystemHealthSummary,
    adminAccess && (tab === "terminal" || tab === "dashboard") ? undefined : "skip",
  );

  /* Integration connection tests (Terminal tab) — unchanged. */
  const testIntegration = useAction(api.systemEvents.testIntegrationConnection);
  const [integrationResults, setIntegrationResults] = useState<
    Record<string, { ok: boolean; detail: string | null }>
  >({});
  const [testingIntegration, setTestingIntegration] = useState<string | null>(null);
  const runIntegrationTest = async (integration: string) => {
    setTestingIntegration(integration);
    try {
      const r = await testIntegration({ integration: integration as never });
      setIntegrationResults((p) => ({ ...p, [integration]: r }));
    } catch (error) {
      setIntegrationResults((p) => ({
        ...p,
        [integration]: {
          ok: false,
          detail: error instanceof Error ? error.message : "Failed.",
        },
      }));
    } finally {
      setTestingIntegration(null);
    }
  };

  /* ── Handlers ── */
  const handlePromote = async () => {
    const r = await promoteSelf();
    if (r.promoted) {
      toast.success(t("admin:gate.promoted", { defaultValue: "Admin access granted. Welcome!" }));
    } else {
      toast.error(
        t("admin:gate.promoteFailed", {
          defaultValue: "Could not grant admin access — an admin account already exists.",
        }),
      );
    }
  };

  /* ── Early returns — gating unchanged ── */
  if (isAdmin === undefined)
    return (
      <DashboardShell>
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      </DashboardShell>
    );

  if (!isAdmin?.isAdmin)
    return (
      <DashboardShell>
        <div className="glass-soft mx-auto flex max-w-lg flex-col items-center rounded-2xl px-6 py-14 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Lock className="size-6" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold tracking-tight">
            {t("admin:gate.title", { defaultValue: "Admins only" })}
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {t("admin:gate.body", {
              defaultValue:
                "The control center is restricted to administrators. If this is the first account on the platform, you can request the bootstrap admin role — otherwise ask the platform owner to set your role to \"admin\".",
            })}
          </p>
          <Button className="mt-6 cursor-pointer rounded-xl" onClick={() => void handlePromote()}>
            <ShieldCheck className="size-4" /> {t("admin:gate.request", { defaultValue: "Request admin access" })}
          </Button>
        </div>
      </DashboardShell>
    );

  /* ── Shell notifications — only real, non-zero queues render. ── */
  const notifications: ShellNotification[] = [];
  if ((pendingPayments?.count ?? 0) > 0) {
    notifications.push({
      id: "payments",
      tone: "warn",
      title: `${pendingPayments!.count} ${t("admin:shell.pendingPayments", {
        defaultValue: "manual payment(s) awaiting review",
        count: pendingPayments!.count,
      })}`,
      detail: t("admin:shell.pendingPaymentsDetail", { defaultValue: "TeleBirr transfers · Payment Reviews" }),
      tab: "payments",
    });
  }
  if ((pendingSeatSubmissions?.length ?? 0) > 0) {
    notifications.push({
      id: "seats",
      tone: "info",
      title: `${pendingSeatSubmissions!.length} ${t("admin:shell.pendingSeats", {
        defaultValue: "school seat request(s) pending",
        count: pendingSeatSubmissions!.length,
      })}`,
      detail: t("admin:shell.pendingSeatsDetail", { defaultValue: "Bulk purchase approvals · Payment Reviews" }),
      tab: "payments",
    });
  }

  /* ════════════════════════════════════════════════════════════════════
     RENDER
     ════════════════════════════════════════════════════════════════════ */
  return (
    <DashboardShell>
      <AdminConsoleShell
        tab={tab}
        onTabChange={setTab}
        role={isAdmin?.role}
        notifications={notifications}
      >
        {/* ══════ DASHBOARD — Executive Command Center ══════ */}
        {tab === "dashboard" && (
          <OverviewSection adminAccess={adminAccess} health={health} onNavigate={setTab} />
        )}

        {/* ══════ USERS — People directory (rebuilt on AdminTable) ══════ */}
        {tab === "users" && <UsersSection adminAccess={adminAccess} />}

        {/* ══════ ADMINS (reused section) ══════ */}
        {tab === "admins" && (
          <SectionErrorBoundary label="Admins">
            <AdminAdminsSection />
          </SectionErrorBoundary>
        )}

        {/* ══════ KEYS (rebuilt + language master toggle) ══════ */}
        {tab === "keys" && <KeysSection adminAccess={adminAccess} />}

        {/* ══════ FINANCE (rebuilt on shared primitives) ══════ */}
        {tab === "finance" && <FinanceSection adminAccess={adminAccess} />}

        {/* ══════ PAYMENT REVIEWS (reused section) ══════ */}
        {tab === "payments" && (
          <SectionErrorBoundary label="Payment Reviews">
            <Suspense fallback={<SectionFallback />}>
              <PaymentReviewsSection />
            </Suspense>
          </SectionErrorBoundary>
        )}

        {/* ══════ SCHOOLS (reused section) ══════ */}
        {tab === "schools" && (
          <SectionErrorBoundary label="Schools">
            <Suspense fallback={<SectionFallback />}>
              <AdminSchoolsSection />
            </Suspense>
          </SectionErrorBoundary>
        )}

        {/* ══════ AFFILIATES (reused section) ══════ */}
        {tab === "affiliates" && (
          <SectionErrorBoundary label="Affiliates">
            <Suspense fallback={<SectionFallback />}>
              <AdminAffiliatesSection />
            </Suspense>
          </SectionErrorBoundary>
        )}

        {/* ══════ FRAUD PATTERNS (reused section) ══════ */}
        {tab === "fraud" && (
          <SectionErrorBoundary label="Fraud Patterns">
            <AdminFraudSection />
          </SectionErrorBoundary>
        )}

        {/* ══════ MARKETING (reused section) ══════ */}
        {tab === "marketing" && (
          <SectionErrorBoundary label="Marketing">
            <Suspense fallback={<SectionFallback />}>
              <AdminMarketingSection />
            </Suspense>
          </SectionErrorBoundary>
        )}

        {/* ══════ TESTIMONIALS (reused section) ══════ */}
        {tab === "testimonials" && (
          <SectionErrorBoundary label="Testimonials">
            <AdminTestimonialsSection />
          </SectionErrorBoundary>
        )}

        {/* ══════ SUBSCRIPTIONS (reused section) ══════ */}
        {tab === "subscriptions" && (
          <SectionErrorBoundary label="Subscriptions">
            <Suspense fallback={<SectionFallback />}>
              <AdminSubscriptionsSection />
            </Suspense>
          </SectionErrorBoundary>
        )}

        {/* ══════ REPORTS (rebuilt) ══════ */}
        {tab === "reports" && <ReportsSection adminAccess={adminAccess} />}

        {/* ══════ TERMINAL (rebuilt) ══════ */}
        {tab === "terminal" && (
          <TerminalSection
            adminAccess={adminAccess}
            health={health}
            integrations={integrations}
            integrationResults={integrationResults}
            testingIntegration={testingIntegration}
            onTestIntegration={(id) => void runIntegrationTest(id)}
          />
        )}

        {/* ══════ BROADCAST (rebuilt + confirm on remove) ══════ */}
        {tab === "broadcast" && (
          <BroadcastSection adminAccess={adminAccess} integrations={integrations} />
        )}

        {/* ══════ SYSTEM (rebuilt) ══════ */}
        {tab === "system" && <SystemSection adminAccess={adminAccess} />}

        {/* ══════ AUDIT LOG (reused section) ══════ */}
        {tab === "audit" && (
          <SectionErrorBoundary label="Audit Log">
            <AdminAuditLogSection />
          </SectionErrorBoundary>
        )}

        {/* ══════ EXAM ENGINE (reused section) ══════ */}
        {tab === "examengine" && (
          <SectionErrorBoundary label="Exam Engine">
            <Suspense fallback={<SectionFallback />}>
              <ExamEngineAdmin />
            </Suspense>
          </SectionErrorBoundary>
        )}

        {/* ══════ AI HEALTH (reused section) ══════ */}
        {tab === "ai" && (
          <SectionErrorBoundary label="AI Health">
            <Suspense fallback={<SectionFallback />}>
              <AdminAiHealthSection />
            </Suspense>
          </SectionErrorBoundary>
        )}

        {/* ══════ MATRIC OS (reused section) ══════ */}
        {tab === "matric" && (
          <SectionErrorBoundary label="Matric OS">
            <Suspense fallback={<SectionFallback />}>
              <MatricAdmin />
            </Suspense>
          </SectionErrorBoundary>
        )}

        {/* ══════ CONTENT (upload pipeline reused + topics reused) ══════ */}
        {tab === "content" && (
          <div className="min-w-0 flex flex-col gap-6">
            <SectionErrorBoundary label="Content">
              <Suspense fallback={<SectionFallback />}>
                <AdminContentSection />
              </Suspense>
            </SectionErrorBoundary>
            <SectionErrorBoundary label="Topics">
              <AdminTopicsSection />
            </SectionErrorBoundary>
          </div>
        )}

        {/* ══════ COVERAGE GAPS (reused section) ══════ */}
        {tab === "coverage" && (
          <SectionErrorBoundary label="Coverage Gaps">
            <AdminCoverageSection />
          </SectionErrorBoundary>
        )}
      </AdminConsoleShell>
    </DashboardShell>
  );
}
