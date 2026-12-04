// ═══════════════════════════════════════════════════════════════════════
// SchoolDirectorConsole — /school-admin (Wave 6 rebuild)
//
// The school director's command center, rebuilt table-first and dense:
// overview stats → license strip → classes table with privacy-preserving
// rosters → seat purchase flow with confirmation → payment history table.
// Class creation lives in a bottom-sheet wizard.
//
// Same backend contract as the old src/pages/SchoolAdmin.tsx — no new or
// renamed Convex functions, no changed arg shapes, no polling:
//
//   queries (single subscription each):
//     schools.directorGetMySchool            () → school | null | undefined
//     schools.directorListClassMembers       ({ classId }) → roster
//                                             (mounted ONLY while a class is
//                                             expanded — the old skip pattern)
//     schools.directorListMySubmissions      ({}) → purchase history
//     configKeys.getSchoolSeatPricing        ({}) → 4 tier rates
//     manualPayments.getPaymentConfig        ({}) → TeleBirr details
//   mutations (exact calls preserved):
//     schools.directorCreateClass            ({ name, gradeLevel, stream })
//     schools.directorGenerateProofUploadUrl ({})
//     schools.directorSubmitSeatPurchase     ({ seatCount, durationMonths,
//                                              transactionRef, proofStorageId })
//
// GATES (preserved):
//   • route-level: main.tsx SchoolFeatureGate (SCHOOL_FEATURE_ENABLED) —
//     untouched, lives outside this file.
//   • school === undefined → loading skeleton.
//   • school === null → "not a school director" gate screen. (The harness
//     empty state resolves fixtures to [], which the guard treats the
//     same as null — production never returns an array here.)
//
// PRIVACY (non-negotiable, aggregate-only):
//   The director dashboard shows CLASS-WIDE aggregates only. Rosters expose
//   the total member count always; individual names appear ONLY for
//   students who opted in via "share detailed progress with school" —
//   exactly what the backend returns and the old page showed. Nothing
//   beyond that is surfaced here, by design.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Armchair,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Copy,
  CreditCard,
  GraduationCap,
  History,
  Info,
  Loader2,
  Plus,
  ShieldCheck,
  Smartphone,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import {
  EmptyState,
  PageHeader,
  ProgressBar,
  SectionCard,
  SkeletonBlock,
  SkeletonLine,
  StatCard,
} from "@/components/ds/app";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { relativeTime } from "@/lib/dates";
import { useFriendlyError } from "@/lib/errors";
import { cn } from "@/lib/utils";

// ── backend shapes (mirrors of the real returns — not re-declared there) ─

type TierPricing = { tier1: number; tier2: number; tier3: number; tier4: number };

type DirectorClass = {
  _id: Id<"schoolClasses">;
  name: string;
  gradeLevel: number;
  stream: string;
  classCode: string;
  memberCount: number;
  createdAt: number;
};

type DirectorSchool = {
  _id: Id<"schools">;
  name: string;
  seatsPurchased: number;
  seatsExpireAt: number | null;
  contactEmail: string | null;
  contactPhone: string | null;
  location: string | null;
  classes: DirectorClass[];
};

type DirectorSubmission = {
  _id: Id<"schoolSeatSubmissions">;
  seatCount: number;
  durationMonths: number;
  tierRate: number;
  totalAmount: number;
  tierUsed: number;
  method: string;
  transactionRef: string;
  status: "pending" | "approved" | "rejected";
  submittedAt: number;
  reviewedAt: number | null;
  rejectionReason: string | null;
};

type PaymentConfig = {
  priceEtb: number;
  slaHours: number;
  goodwillBonusHours: number;
  telebirrNumber: string;
  telebirrName: string;
};

// ── helpers — mirror the backend getTierRateForSeatCount exactly ─────────

function tierForSeatCount(seats: number): 1 | 2 | 3 | 4 {
  if (seats >= 100) return 4;
  if (seats >= 50) return 3;
  if (seats >= 20) return 2;
  return 1;
}

function rateForSeatCount(seats: number, p: TierPricing): number {
  if (seats >= 100) return p.tier4;
  if (seats >= 50) return p.tier3;
  if (seats >= 20) return p.tier2;
  return p.tier1;
}

const fmtMoney = (n: number) => (Number.isFinite(n) ? n.toLocaleString("en-US") : "0");

const EXPIRING_SOON_DAYS = 14;
const DAY_MS = 86_400_000;

/**
 * Fixture-shape guard for the rebuild harness: the shared "empty" state
 * resolver returns [] for any registered path not in NULL_PATHS, and this
 * page's school query legitimately resolves to null in production. A
 * non-object (null / array) therefore means "no school" — same gate, no
 * behavior change for the real backend, which only ever returns the doc
 * object, null, or undefined.
 */
function isObjectDoc(v: unknown): boolean {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

async function copyText(text: string, okMsg: string, failMsg: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(okMsg);
  } catch {
    toast.error(failMsg);
  }
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function SchoolDirectorConsole() {
  const { t } = useTranslation(["dashboard", "common"]);
  const schoolRaw = useQuery(api.schools.directorGetMySchool);
  const pricingRaw = useQuery(api.configKeys.getSchoolSeatPricing, {});
  const paymentConfigRaw = useQuery(api.manualPayments.getPaymentConfig, {});
  const submissionsRaw = useQuery(api.schools.directorListMySubmissions, {});

  const [createOpen, setCreateOpen] = useState(false);
  const [expandedClassId, setExpandedClassId] = useState<string | null>(null);

  // ── gates (preserved: undefined → loading, null/[] → not-a-director) ──
  if (schoolRaw === undefined) {
    return (
      <DashboardShell>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-3">
            <SkeletonLine className="h-3 w-44" />
            <SkeletonLine className="h-9 w-80 max-w-full" />
            <SkeletonLine className="h-3 w-64 max-w-full" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBlock key={i} className="h-32" />
            ))}
          </div>
          <SkeletonBlock className="h-64" />
          <SkeletonBlock className="h-80" />
        </div>
      </DashboardShell>
    );
  }

  const school = isObjectDoc(schoolRaw) ? (schoolRaw as DirectorSchool) : null;

  if (school === null) {
    return (
      <DashboardShell>
        <SectionCard className="mx-auto mt-16 max-w-md">
          <EmptyState
            icon={Building2}
            title={t("dashboard:schoolAdmin.notDirector.title", {
              defaultValue: "Not a school director",
            })}
            body={t("dashboard:schoolAdmin.notDirector.body", {
              defaultValue:
                "This dashboard is for designated school directors. If you believe this is an error, contact the platform admin.",
            })}
          />
        </SectionCard>
      </DashboardShell>
    );
  }

  // Non-object pricing/config fixtures (harness "empty" state) fall back to
  // the same "unset" rendering as the old page's undefined.
  const pricing = isObjectDoc(pricingRaw) ? (pricingRaw as TierPricing) : undefined;
  const paymentConfig = isObjectDoc(paymentConfigRaw)
    ? (paymentConfigRaw as PaymentConfig)
    : null;
  const submissions = Array.isArray(submissionsRaw)
    ? (submissionsRaw as DirectorSubmission[])
    : [];
  const submissionsLoading = submissionsRaw === undefined;

  // ── license state (logic preserved verbatim from the old page) ────────
  const now = Date.now();
  const hasLicense = school.seatsExpireAt !== null;
  const daysLeft = school.seatsExpireAt
    ? Math.ceil((school.seatsExpireAt - now) / DAY_MS)
    : null;
  const licenseExpired = daysLeft !== null && daysLeft <= 0;
  const licenseExpiring =
    daysLeft !== null && daysLeft > 0 && daysLeft <= EXPIRING_SOON_DAYS;
  const totalMembers = school.classes.reduce((sum, c) => sum + c.memberCount, 0);
  // License progress bar — assumes a 12-month max window; the bar fills by
  // remaining fraction of the most recent 365 days. Simple + honest.
  const licenseProgress = school.seatsExpireAt
    ? Math.max(0, Math.min(100, (Math.min(daysLeft ?? 0, 365) / 365) * 100))
    : 0;
  const seatsAvailable = Math.max(0, school.seatsPurchased - totalMembers);
  const pendingSub = submissions.find((s) => s.status === "pending");

  return (
    <DashboardShell>
      <div className="flex flex-col gap-5 sm:gap-6">
        {/* ══════ HEADER ══════ */}
        <PageHeader
          eyebrow={t("dashboard:schoolAdmin.eyebrow", {
            defaultValue: "School administration",
          })}
          eyebrowIcon={Building2}
          eyebrowTone="plum"
          title={school.name}
          lede={t("dashboard:schoolAdmin.lede", {
            defaultValue:
              "Classes, aggregate seat usage, and premium licensing — all in one dense overview.",
          })}
          actions={
            <Button
              className="interactive-press cursor-pointer gap-2 rounded-xl"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-4" aria-hidden />
              {t("dashboard:schoolAdmin.classes.newClass", {
                defaultValue: "New class",
              })}
            </Button>
          }
        />

        {/* ══════ LICENSE STRIP ══════ */}
        {hasLicense && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <SectionCard
              title={t("dashboard:schoolAdmin.license.title", {
                defaultValue: "Premium license",
              })}
              icon={ShieldCheck}
              actions={
                <Badge
                  className={cn(
                    "gap-1 border font-mono text-[9px] font-bold uppercase",
                    licenseExpired
                      ? "border-rose-400/30 bg-rose-400/10 text-rose-300"
                      : licenseExpiring
                        ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                        : "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
                  )}
                >
                  <Calendar className="size-2.5" aria-hidden />
                  {licenseExpired
                    ? t("dashboard:schoolAdmin.license.ended", {
                        d: -daysLeft!,
                        defaultValue: "ended {{d}}d ago",
                      })
                    : t("dashboard:schoolAdmin.license.daysLeft", {
                        d: daysLeft,
                        defaultValue: "{{d}}d left",
                      })}
                </Badge>
              }
            >
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="type-mono text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                    {t("dashboard:schoolAdmin.license.until", {
                      date: new Date(school.seatsExpireAt!).toLocaleDateString(),
                      defaultValue: "until {{date}}",
                    })}
                  </p>
                  <p className="type-caption text-muted-foreground">
                    {t("dashboard:schoolAdmin.license.daysRemaining", {
                      d: Math.max(0, daysLeft!),
                      defaultValue:
                        daysLeft === 1 ? "{{d}} day remaining" : "{{d}} days remaining",
                    })}
                  </p>
                </div>
                <ProgressBar
                  value={licenseProgress}
                  tone={
                    licenseExpired ? "teal" : licenseExpiring ? "gold" : "forest"
                  }
                  className={cn(
                    licenseExpired && "[&>div]:bg-rose-400",
                    licenseExpiring && "[&>div]:bg-amber-400",
                  )}
                />
                {(licenseExpiring || licenseExpired || !pendingSub) && (
                  <p
                    className={cn(
                      "flex items-start gap-1.5 text-[11px]",
                      licenseExpired ? "text-rose-300" : "text-amber-300",
                    )}
                  >
                    <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
                    {licenseExpired
                      ? t("dashboard:schoolAdmin.license.expiredNote", {
                          defaultValue:
                            "Your school's premium access has ended — your students' premium features are paused. Renew below and they're back instantly, no data lost.",
                        })
                      : licenseExpiring
                        ? t("dashboard:schoolAdmin.license.expiringNote", {
                            date: new Date(school.seatsExpireAt!).toLocaleDateString(),
                            defaultValue:
                              "License is running low — renew before {{date}} so your students keep uninterrupted premium access.",
                          })
                        : t("dashboard:schoolAdmin.license.timeLimitedNote", {
                            defaultValue:
                              "Seat licenses are time-limited. When a license ends, students keep their accounts and history — premium features pause until renewal. Nothing is ever deleted.",
                          })}
                  </p>
                )}
                {/* Aggregate seat usage — counts only, never individuals */}
                <div className="flex items-center gap-3">
                  <ProgressBar
                    value={
                      school.seatsPurchased > 0
                        ? Math.min(100, (totalMembers / school.seatsPurchased) * 100)
                        : 0
                    }
                    tone="teal"
                    className="h-1 flex-1"
                  />
                  <span className="type-mono shrink-0 text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    {totalMembers}/{school.seatsPurchased}
                  </span>
                </div>
              </div>
            </SectionCard>
          </motion.div>
        )}
        {!hasLicense && (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5">
            <Info className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <p className="type-caption text-muted-foreground">
              {t("dashboard:schoolAdmin.license.noLicense", {
                defaultValue:
                  "No license yet — purchase seats below to activate premium for your students.",
              })}
            </p>
          </div>
        )}

        {/* ══════ OVERVIEW STATS (aggregate only) ══════ */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          <StatCard
            icon={Users}
            tone="forest"
            label={t("dashboard:schoolAdmin.stats.studentsJoined", {
              defaultValue: "Students joined",
            })}
            value={totalMembers}
            sub={t("dashboard:schoolAdmin.stats.acrossAllClasses", {
              defaultValue: "across all classes",
            })}
          />
          <StatCard
            icon={GraduationCap}
            tone="teal"
            label={t("dashboard:schoolAdmin.stats.classes", {
              defaultValue: "Classes",
            })}
            value={school.classes.length}
            sub={t("dashboard:schoolAdmin.stats.shareCodes", {
              defaultValue: "each with a share code",
            })}
          />
          <StatCard
            icon={Armchair}
            tone="gold"
            label={t("dashboard:schoolAdmin.stats.seatsLicensed", {
              defaultValue: "Seats licensed",
            })}
            value={school.seatsPurchased}
            sub={t("dashboard:schoolAdmin.stats.seatsAvailable", {
              n: seatsAvailable,
              defaultValue: "{{n}} available",
            })}
          />
          <StatCard
            icon={Clock}
            tone={licenseExpired ? "terracotta" : "plum"}
            label={t("dashboard:schoolAdmin.stats.daysRemaining", {
              defaultValue: "Days remaining",
            })}
            value={hasLicense ? Math.max(0, daysLeft!) : "—"}
            sub={
              !hasLicense
                ? t("dashboard:schoolAdmin.license.noLicenseBadge", {
                    defaultValue: "no license yet",
                  })
                : licenseExpired
                  ? t("dashboard:schoolAdmin.license.expiredShort", {
                      defaultValue: "license ended",
                    })
                  : licenseExpiring
                    ? t("dashboard:schoolAdmin.license.renewSoon", {
                        defaultValue: "renew soon",
                      })
                    : t("dashboard:schoolAdmin.license.active", {
                        defaultValue: "active license",
                      })
            }
          />
        </motion.div>

        {/* ══════ CLASSES TABLE ══════ */}
        <ClassesSection
          classes={school.classes}
          seatsPurchased={school.seatsPurchased}
          expandedClassId={expandedClassId}
          onToggle={(id) => setExpandedClassId((p) => (p === id ? null : id))}
          onNewClass={() => setCreateOpen(true)}
        />

        {/* ══════ PURCHASE SEATS ══════ */}
        <SeatPurchasePanel
          pricing={pricing}
          telebirrNumber={paymentConfig?.telebirrNumber ?? ""}
          telebirrName={paymentConfig?.telebirrName ?? ""}
          hasPending={!!pendingSub}
        />

        {/* ══════ PAYMENT HISTORY ══════ */}
        <PaymentHistory submissions={submissions} loading={submissionsLoading} />
      </div>

      <CreateClassSheet open={createOpen} onOpenChange={setCreateOpen} />
    </DashboardShell>
  );
}

// ---------------------------------------------------------------------------
// Classes — dense table (desktop) + stacked rows (mobile), expandable
// privacy-preserving rosters. Table-first, no individual browsing beyond
// the roster the old page already offered.
// ---------------------------------------------------------------------------

function ClassesSection({
  classes,
  seatsPurchased,
  expandedClassId,
  onToggle,
  onNewClass,
}: {
  classes: DirectorClass[];
  seatsPurchased: number;
  expandedClassId: string | null;
  onToggle: (id: string) => void;
  onNewClass: () => void;
}) {
  const { t } = useTranslation(["dashboard", "common"]);

  const copyCode = (code: string) =>
    void copyText(
      code,
      t("dashboard:schoolAdmin.classes.codeCopied", {
        defaultValue: "Class code copied.",
      }),
      t("dashboard:schoolAdmin.classes.copyFailed", {
        defaultValue: "Could not copy.",
      }),
    );

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
    >
      <SectionCard
        title={t("dashboard:schoolAdmin.classes.title", { defaultValue: "Classes" })}
        icon={GraduationCap}
        actions={
          <Badge className="border border-border bg-muted font-mono text-[9px] font-bold text-muted-foreground">
            {classes.length}
          </Badge>
        }
        bodyClassName="p-0 sm:p-0"
      >
        {classes.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title={t("dashboard:schoolAdmin.classes.emptyTitle", {
              defaultValue: "No classes yet",
            })}
            body={t("dashboard:schoolAdmin.classes.emptyBody", {
              defaultValue:
                "Create your first class — students join with the shareable code.",
            })}
            action={
              <Button
                className="interactive-press cursor-pointer gap-2 rounded-xl"
                onClick={onNewClass}
              >
                <Plus className="size-4" aria-hidden />
                {t("dashboard:schoolAdmin.classes.newClass", {
                  defaultValue: "New class",
                })}
              </Button>
            }
          />
        ) : (
          <>
            {/* Desktop — dense table */}
            <div className="hidden sm:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="type-mono text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      {t("dashboard:schoolAdmin.classes.colClass", {
                        defaultValue: "Class",
                      })}
                    </TableHead>
                    <TableHead className="type-mono text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      {t("dashboard:schoolAdmin.classes.colMembers", {
                        defaultValue: "Members",
                      })}
                    </TableHead>
                    <TableHead className="type-mono text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      {t("dashboard:schoolAdmin.classes.colCode", {
                        defaultValue: "Code",
                      })}
                    </TableHead>
                    <TableHead className="w-12" aria-label={t("dashboard:schoolAdmin.roster.viewRoster", { defaultValue: "View roster" })} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {classes.map((c) => (
                    <ClassTableRows
                      key={c._id}
                      klass={c}
                      seatsPurchased={seatsPurchased}
                      expanded={expandedClassId === c._id}
                      onToggle={() => onToggle(c._id)}
                      onCopy={() => copyCode(c.classCode)}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile — stacked rows */}
            <div className="flex flex-col gap-2 p-4 sm:hidden">
              {classes.map((c) => {
                const expanded = expandedClassId === c._id;
                return (
                  <div
                    key={c._id}
                    className="glass-soft overflow-hidden rounded-2xl border border-white/5"
                  >
                    <div className="flex items-center gap-3 px-3.5 py-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-400/10 text-violet-300">
                        <GraduationCap className="size-4" aria-hidden />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate type-body font-bold">{c.name}</p>
                        <p className="type-caption text-muted-foreground">
                          {t("dashboard:schoolAdmin.classes.gradeStream", {
                            grade: c.gradeLevel,
                            stream: c.stream,
                            defaultValue: "Grade {{grade}} · {{stream}}",
                          })}{" "}
                          ·{" "}
                          {t("dashboard:schoolAdmin.roster.memberCount", {
                            n: c.memberCount,
                            defaultValue: "{{n}} members",
                          })}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyCode(c.classCode)}
                        aria-label={t("dashboard:schoolAdmin.classes.copyCode", {
                          defaultValue: "Copy class code",
                        })}
                        className="flex shrink-0 items-center gap-1 rounded-lg border border-violet-400/30 bg-violet-400/10 px-2 py-1.5 font-mono text-[11px] font-bold text-violet-300 transition hover:bg-violet-400/20"
                      >
                        <Copy className="size-3" aria-hidden /> {c.classCode}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggle(c._id)}
                        aria-label={t("dashboard:schoolAdmin.roster.viewRoster", {
                          defaultValue: "View roster",
                        })}
                        aria-expanded={expanded}
                        className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
                      >
                        <ChevronDown
                          className={cn(
                            "size-4 transition-transform",
                            expanded && "rotate-180",
                          )}
                          aria-hidden
                        />
                      </button>
                    </div>
                    <AnimatePresence initial={false}>
                      {expanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.22, ease: "easeInOut" }}
                          className="overflow-hidden border-t border-white/5"
                        >
                          <ClassRoster classId={c._id} memberCount={c.memberCount} />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </SectionCard>
    </motion.div>
  );
}

/** One class = one main row (+ roster row when expanded). Desktop only. */
function ClassTableRows({
  klass,
  seatsPurchased,
  expanded,
  onToggle,
  onCopy,
}: {
  klass: DirectorClass;
  seatsPurchased: number;
  expanded: boolean;
  onToggle: () => void;
  onCopy: () => void;
}) {
  const { t } = useTranslation(["dashboard", "common"]);
  return (
    <>
      <TableRow className={cn(expanded && "bg-muted/40")}>
        <TableCell className="max-w-[22rem] py-3">
          <p className="truncate text-sm font-bold">{klass.name}</p>
          <p className="type-caption text-muted-foreground">
            {t("dashboard:schoolAdmin.classes.gradeStream", {
              grade: klass.gradeLevel,
              stream: klass.stream,
              defaultValue: "Grade {{grade}} · {{stream}}",
            })}
          </p>
        </TableCell>
        <TableCell className="py-3">
          <div className="flex items-center gap-2">
            <span className="type-mono text-sm font-extrabold tabular-nums">
              {klass.memberCount}
            </span>
            <span className="type-caption text-muted-foreground">
              / {seatsPurchased}
            </span>
            <ProgressBar
              value={
                seatsPurchased > 0
                  ? Math.min(100, (klass.memberCount / seatsPurchased) * 100)
                  : 0
              }
              tone="teal"
              className="hidden h-1 w-16 lg:block"
            />
          </div>
        </TableCell>
        <TableCell className="py-3">
          <button
            type="button"
            onClick={onCopy}
            aria-label={t("dashboard:schoolAdmin.classes.copyCode", {
              defaultValue: "Copy class code",
            })}
            title={t("dashboard:schoolAdmin.classes.copyCode", {
              defaultValue: "Copy class code",
            })}
            className="flex items-center gap-1.5 rounded-lg border border-violet-400/30 bg-violet-400/10 px-2.5 py-1.5 font-mono text-xs font-bold text-violet-300 transition hover:bg-violet-400/20"
          >
            <Copy className="size-3" aria-hidden /> {klass.classCode}
          </button>
        </TableCell>
        <TableCell className="py-3">
          <button
            type="button"
            onClick={onToggle}
            aria-label={t("dashboard:schoolAdmin.roster.viewRoster", {
              defaultValue: "View roster",
            })}
            aria-expanded={expanded}
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
          >
            <ChevronDown
              className={cn("size-4 transition-transform", expanded && "rotate-180")}
              aria-hidden
            />
          </button>
        </TableCell>
      </TableRow>
      {expanded && (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={4} className="p-0">
            <div className="border-t border-white/5">
              <ClassRoster classId={klass._id} memberCount={klass.memberCount} />
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Class roster — privacy-preserving. Total count is always shown; individual
// names appear ONLY for students who opted in via "share detailed progress
// with school" in Settings. This is the promise we make on the landing page,
// and the dashboard honors it literally. (Query mounts only while expanded.)
// ---------------------------------------------------------------------------

function ClassRoster({
  classId,
  memberCount,
}: {
  classId: Id<"schoolClasses">;
  memberCount: number;
}) {
  const { t } = useTranslation(["dashboard", "common"]);
  const roster = useQuery(api.schools.directorListClassMembers, { classId });

  return (
    <div className="flex flex-col gap-2 p-3.5">
      <div className="flex items-start gap-2">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-300" aria-hidden />
        <p className="text-[11px] text-muted-foreground">
          <span className="font-bold text-foreground">
            {t("dashboard:schoolAdmin.roster.studentsInClass", {
              n: memberCount,
              defaultValue: memberCount === 1 ? "{{n}} student" : "{{n}} students",
            })}
          </span>{" "}
          {roster && isObjectDoc(roster) && roster.optedInCount < roster.totalMembers
            ? t("dashboard:schoolAdmin.roster.privacyOptOut", {
                n: roster.totalMembers - roster.optedInCount,
                defaultValue:
                  "{{n}} haven't opted in to progress sharing — their names stay private, by design.",
              })
            : t("dashboard:schoolAdmin.roster.privacyOptInOnly", {
                defaultValue:
                  "Only students who chose to share progress are listed.",
              })}
        </p>
      </div>
      {roster === undefined ? (
        <div className="flex flex-col gap-1.5 py-1">
          <SkeletonLine className="h-7 w-full" />
          <SkeletonLine className="h-7 w-4/5" />
        </div>
      ) : !isObjectDoc(roster) || roster.optedIn.length === 0 ? (
        <p className="rounded-xl bg-white/[0.03] px-3 py-3 text-center text-[11px] text-muted-foreground">
          {t("dashboard:schoolAdmin.roster.empty", {
            defaultValue: "No students have opted in to progress sharing yet.",
          })}
        </p>
      ) : (
        <div className="flex flex-col gap-1">
          {roster.optedIn.map((m) => (
            <div
              key={m._id}
              className="flex items-center gap-2 rounded-lg bg-white/[0.03] px-2.5 py-1.5"
            >
              <span className="flex size-5 shrink-0 items-center justify-center rounded bg-violet-400/10 font-mono text-[9px] font-bold text-violet-300">
                {m.studentName.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs font-semibold">
                {m.studentName}
              </span>
              {m.studentEmail && (
                <span className="hidden truncate font-mono text-[10px] text-muted-foreground sm:block">
                  {m.studentEmail}
                </span>
              )}
              <Badge className="shrink-0 border-emerald-400/30 bg-emerald-400/10 font-mono text-[8px] uppercase text-emerald-300">
                {t("dashboard:schoolAdmin.roster.optedInBadge", {
                  defaultValue: "opted in",
                })}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Seat purchase panel — live tier calculator + TeleBirr payment + submit
// with a confirmation dialog (the submission locks in amounts — a
// destructive-ish action that deserves an explicit confirm).
// ---------------------------------------------------------------------------

function SeatPurchasePanel({
  pricing,
  telebirrNumber,
  telebirrName,
  hasPending,
}: {
  pricing: TierPricing | undefined;
  telebirrNumber: string;
  telebirrName: string;
  hasPending: boolean;
}) {
  const { t } = useTranslation(["dashboard", "common"]);
  const friendlyError = useFriendlyError();
  const generateUploadUrl = useMutation(api.schools.directorGenerateProofUploadUrl);
  const submitPurchase = useMutation(api.schools.directorSubmitSeatPurchase);

  const [seats, setSeats] = useState(40);
  const [months, setMonths] = useState(3);
  const [txRef, setTxRef] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const tier = tierForSeatCount(seats);
  const rate = pricing ? rateForSeatCount(seats, pricing) : 0;
  const total = rate * seats * months;

  const seatsLabel = t("dashboard:schoolAdmin.seats.seatsUnit", {
    n: seats,
    defaultValue: seats === 1 ? "{{n}} seat" : "{{n}} seats",
  });
  const monthsLabel = t("dashboard:schoolAdmin.seats.monthsUnit", {
    n: months,
    defaultValue: months === 1 ? "{{n}} month" : "{{n}} months",
  });

  const validate = (): string | null => {
    if (!txRef.trim()) {
      return t("dashboard:schoolAdmin.seats.needTxRef", {
        defaultValue: "Enter the TeleBirr transaction reference from your SMS.",
      });
    }
    if (!proofFile) {
      return t("dashboard:schoolAdmin.seats.needProof", {
        defaultValue: "Attach a screenshot of the payment confirmation.",
      });
    }
    return null;
  };

  // Confirmation-dialog entry point — the actual submission happens in
  // confirmSubmit below (same 3-step flow as the old page).
  const requestSubmit = () => {
    const problem = validate();
    if (problem) {
      toast.error(problem);
      return;
    }
    setConfirmOpen(true);
  };

  const confirmSubmit = async () => {
    setSubmitting(true);
    try {
      // Step 1 — one-time upload URL from Convex storage.
      const uploadUrl = await generateUploadUrl({});

      // Step 2 — upload the proof screenshot via XHR (progress tracking).
      const storageId = await new Promise<string>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", uploadUrl);
        xhr.upload.addEventListener("progress", (e) => {
          if (e.lengthComputable) setUploadPct(Math.round((e.loaded / e.total) * 100));
        });
        xhr.addEventListener("load", () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const res = JSON.parse(xhr.responseText) as { storageId: string };
              resolve(res.storageId);
            } catch {
              reject(new Error("Upload succeeded but response was malformed."));
            }
          } else {
            reject(new Error(`Upload failed (${xhr.status}).`));
          }
        });
        xhr.addEventListener("error", () => reject(new Error("Upload failed.")));
        xhr.send(proofFile);
      });

      // Step 3 — submit with a snapshot of the calculated values. A later
      // price change never affects an already-submitted request.
      const result = await submitPurchase({
        seatCount: seats,
        durationMonths: months,
        transactionRef: txRef.trim(),
        proofStorageId: storageId,
      });

      toast.success(
        t("dashboard:schoolAdmin.seats.success", {
          total: fmtMoney(result?.totalAmount ?? total),
          seats: seatsLabel,
          months: monthsLabel,
          defaultValue:
            "Submitted! {{total}} ETB for {{seats}} × {{months}} — the admin reviews it shortly.",
        }),
        { duration: 8000 },
      );
      setTxRef("");
      setProofFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setConfirmOpen(false);
    } catch (e) {
      toast.error(
        friendlyError(
          e,
          t("dashboard:schoolAdmin.seats.submitFailed", {
            defaultValue: "Submission failed — please try again.",
          }),
        ),
      );
    } finally {
      setSubmitting(false);
      setUploadPct(null);
    }
  };

  const tierColors: Record<number, string> = {
    1: "border-teal-400/30 bg-teal-400/10 text-teal-300",
    2: "border-violet-400/30 bg-violet-400/10 text-violet-300",
    3: "border-amber-400/30 bg-amber-400/10 text-amber-300",
    4: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
    >
      <SectionCard
        title={t("dashboard:schoolAdmin.seats.title", {
          defaultValue: "Purchase seats",
        })}
        icon={CreditCard}
      >
        <p className="type-caption -mt-1 text-muted-foreground">
          {t("dashboard:schoolAdmin.seats.subtitle", {
            defaultValue:
              "Bulk premium for your students — the bigger the group, the lower the per-seat rate",
          })}
        </p>

        {hasPending && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3.5 py-2.5">
            <Clock className="mt-0.5 size-3.5 shrink-0 text-amber-300" aria-hidden />
            <p className="text-[11px] text-amber-200/90">
              {t("dashboard:schoolAdmin.seats.pendingNotice", {
                defaultValue:
                  "You already have a purchase awaiting review. You can submit another — the admin processes them in order.",
              })}
            </p>
          </div>
        )}

        {/* Tier table */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              { t: 1, range: "1–19", key: "tier1" as const },
              { t: 2, range: "20–49", key: "tier2" as const },
              { t: 3, range: "50–99", key: "tier3" as const },
              { t: 4, range: "100+", key: "tier4" as const },
            ] as const
          ).map(({ t: tierNum, range, key }) => (
            <div
              key={tierNum}
              className={cn(
                "rounded-xl border p-2.5 transition-colors",
                tier === tierNum
                  ? tierColors[tierNum]
                  : "border-white/[0.06] bg-white/[0.02] text-muted-foreground",
              )}
            >
              <p className="type-mono text-[9px] font-bold uppercase tracking-[0.14em]">
                {t("dashboard:schoolAdmin.seats.tierLabel", {
                  n: tierNum,
                  defaultValue: "Tier {{n}}",
                })}
              </p>
              <p className="mt-0.5 font-mono text-sm font-extrabold">
                {pricing ? `${fmtMoney(pricing[key])} ብር` : "…"}
              </p>
              <p className="font-mono text-[9px] opacity-70">
                {range}{" "}
                {t("dashboard:schoolAdmin.seats.perMonth", {
                  defaultValue: "seats / month",
                })}
              </p>
            </div>
          ))}
        </div>

        {/* Live calculator */}
        <div className="glass-soft mt-4 rounded-2xl p-4">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <label className="type-caption font-semibold text-muted-foreground">
                  {t("dashboard:schoolAdmin.seats.seatsLabel", {
                    defaultValue: "Seats",
                  })}
                </label>
                <span className="font-mono text-sm font-extrabold tabular-nums text-violet-300">
                  {seats}
                </span>
              </div>
              <Slider
                value={[seats]}
                onValueChange={([v]) => setSeats(v ?? 1)}
                min={1}
                max={500}
                step={1}
                className="mt-2.5 cursor-pointer"
                aria-label={t("dashboard:schoolAdmin.seats.seatsLabel", {
                  defaultValue: "Seats",
                })}
              />
              <div className="mt-1 flex justify-between font-mono text-[9px] text-muted-foreground/60">
                <span>1</span>
                <span>20</span>
                <span>50</span>
                <span>100</span>
                <span>500</span>
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="type-caption font-semibold text-muted-foreground">
                  {t("dashboard:schoolAdmin.seats.durationLabel", {
                    defaultValue: "Duration",
                  })}
                </label>
                <span className="font-mono text-sm font-extrabold tabular-nums text-violet-300">
                  {monthsLabel}
                </span>
              </div>
              <Slider
                value={[months]}
                onValueChange={([v]) => setMonths(v ?? 1)}
                min={1}
                max={12}
                step={1}
                className="mt-2.5 cursor-pointer"
                aria-label={t("dashboard:schoolAdmin.seats.durationLabel", {
                  defaultValue: "Duration",
                })}
              />
              <div className="mt-1 flex justify-between font-mono text-[9px] text-muted-foreground/60">
                <span>1</span>
                <span>3</span>
                <span>6</span>
                <span>9</span>
                <span>12</span>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                className={cn(
                  "border font-mono text-[10px] font-bold",
                  tierColors[tier],
                )}
              >
                {t("dashboard:schoolAdmin.seats.rateBadge", {
                  n: tier,
                  rate: fmtMoney(rate),
                  defaultValue: "Tier {{n}} — {{rate}} ETB/seat/mo",
                })}
              </Badge>
              <span className="font-mono text-[11px] text-muted-foreground">
                {seats} × {months} × {fmtMoney(rate)}
              </span>
            </div>
            <div className="text-right">
              <p className="type-mono text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                {t("dashboard:schoolAdmin.seats.estimatedTotal", {
                  defaultValue: "Estimated total",
                })}
              </p>
              <motion.p
                key={total}
                initial={{ scale: 0.92, opacity: 0.6 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.18 }}
                className="font-mono text-2xl font-extrabold tabular-nums text-amber-300"
              >
                {fmtMoney(total)} <span className="text-sm">ETB</span>
              </motion.p>
            </div>
          </div>
        </div>

        {/* Payment instructions + submit */}
        <div className="mt-4 flex flex-col gap-3">
          {telebirrNumber ? (
            <div className="flex items-center gap-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.05] px-3.5 py-3">
              <Smartphone className="size-4 shrink-0 text-amber-300" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="type-mono text-[9px] font-bold uppercase tracking-[0.14em] text-amber-300">
                  {t("dashboard:schoolAdmin.seats.payVia", {
                    total: fmtMoney(total),
                    defaultValue: "Pay via TeleBirr — send exactly {{total}} ETB",
                  })}
                </p>
                <p className="font-mono text-lg font-extrabold">{telebirrNumber}</p>
                {telebirrName && (
                  <p className="text-[10px] text-muted-foreground">{telebirrName}</p>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-lg bg-white/5 font-mono text-[10px]"
                onClick={() =>
                  void copyText(
                    telebirrNumber,
                    t("dashboard:schoolAdmin.seats.telebirrCopied", {
                      defaultValue: "TeleBirr number copied.",
                    }),
                    t("dashboard:schoolAdmin.classes.copyFailed", {
                      defaultValue: "Could not copy.",
                    }),
                  )
                }
              >
                <ClipboardCheck className="size-3" aria-hidden />
                {t("dashboard:schoolAdmin.seats.copy", { defaultValue: "Copy" })}
              </Button>
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
              <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <p className="text-[11px] text-muted-foreground">
                {t("dashboard:schoolAdmin.seats.noTelebirr", {
                  defaultValue:
                    "TeleBirr receiving details aren't published yet — contact the platform admin for payment instructions.",
                })}
              </p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label className="type-caption font-semibold text-muted-foreground">
                {t("dashboard:schoolAdmin.seats.txRef", {
                  defaultValue: "Transaction reference *",
                })}
              </label>
              <Input
                value={txRef}
                onChange={(e) => setTxRef(e.target.value)}
                placeholder={t("dashboard:schoolAdmin.seats.txRefPlaceholder", {
                  defaultValue: "From your TeleBirr SMS",
                })}
                className="h-10 rounded-xl bg-white/5 font-mono text-xs"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="type-caption font-semibold text-muted-foreground">
                {t("dashboard:schoolAdmin.seats.proof", {
                  defaultValue: "Payment screenshot *",
                })}
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                aria-label={t("dashboard:schoolAdmin.seats.proof", {
                  defaultValue: "Payment screenshot *",
                })}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-xs text-muted-foreground transition-colors hover:bg-white/10"
              >
                <Upload className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">
                  {proofFile
                    ? proofFile.name
                    : t("dashboard:schoolAdmin.seats.proofPlaceholder", {
                        defaultValue: "Attach confirmation screenshot",
                      })}
                </span>
              </button>
            </div>
          </div>

          {uploadPct !== null && (
            <div>
              <ProgressBar value={uploadPct} tone="gold" className="h-1.5" />
              <p className="mt-1 font-mono text-[9px] text-muted-foreground">
                {t("dashboard:schoolAdmin.seats.uploading", {
                  pct: uploadPct,
                  defaultValue: "Uploading proof… {{pct}}%",
                })}
              </p>
            </div>
          )}

          <Button
            className="interactive-press cursor-pointer gap-2 rounded-xl self-start"
            onClick={requestSubmit}
            disabled={submitting || uploadPct !== null}
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <CreditCard className="size-4" aria-hidden />
            )}
            {submitting
              ? t("dashboard:schoolAdmin.seats.submitting", {
                  defaultValue: "Submitting…",
                })
              : t("dashboard:schoolAdmin.seats.submit", {
                  defaultValue: "Submit purchase for review",
                })}
          </Button>
          <p className="flex items-start gap-1.5 text-[10px] text-muted-foreground/70">
            <Info className="mt-0.5 size-3 shrink-0" aria-hidden />
            {t("dashboard:schoolAdmin.seats.snapshotNote", {
              defaultValue:
                "The total, tier, and duration are locked in when you submit — a later price change never affects your request.",
            })}
          </p>
        </div>
      </SectionCard>

      {/* Confirmation dialog — submission snapshot before locking in */}
      <Dialog open={confirmOpen} onOpenChange={(v) => !submitting && setConfirmOpen(v)}>
        <DialogContent className="glass-panel max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CreditCard className="size-4 text-violet-300" aria-hidden />
              {t("dashboard:schoolAdmin.confirm.title", {
                defaultValue: "Confirm purchase submission",
              })}
            </DialogTitle>
            <DialogDescription>
              {t("dashboard:schoolAdmin.confirm.body", {
                defaultValue:
                  "This locks in the amounts below and sends your request to the platform admin for review.",
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="glass-soft flex flex-col gap-1.5 rounded-xl px-3.5 py-3 font-mono text-xs">
            <p className="flex justify-between gap-4">
              <span className="text-muted-foreground">{seatsLabel}</span>
              <span className="font-bold">{seats}</span>
            </p>
            <p className="flex justify-between gap-4">
              <span className="text-muted-foreground">{monthsLabel}</span>
              <span className="font-bold">{months}</span>
            </p>
            <p className="flex justify-between gap-4">
              <span className="text-muted-foreground">
                {t("dashboard:schoolAdmin.confirm.rate", {
                  defaultValue: "Tier rate",
                })}
              </span>
              <span className="font-bold">{fmtMoney(rate)} ETB/seat/mo</span>
            </p>
            <p className="mt-1 flex justify-between gap-4 border-t border-white/[0.06] pt-2 text-sm">
              <span className="text-muted-foreground">
                {t("dashboard:schoolAdmin.seats.estimatedTotal", {
                  defaultValue: "Estimated total",
                })}
              </span>
              <span className="font-extrabold text-amber-300">
                {fmtMoney(total)} ETB
              </span>
            </p>
          </div>
          <p className="flex items-start gap-1.5 text-[10px] text-muted-foreground/70">
            <Info className="mt-0.5 size-3 shrink-0" aria-hidden />
            {t("dashboard:schoolAdmin.seats.snapshotNote", {
              defaultValue:
                "The total, tier, and duration are locked in when you submit — a later price change never affects your request.",
            })}
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              className="cursor-pointer rounded-xl bg-white/5"
              onClick={() => setConfirmOpen(false)}
              disabled={submitting}
            >
              {t("common:actions.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button
              className="cursor-pointer rounded-xl"
              onClick={() => void confirmSubmit()}
              disabled={submitting || uploadPct !== null}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <CheckCircle2 className="size-4" aria-hidden />
              )}
              {submitting
                ? t("dashboard:schoolAdmin.seats.submitting", {
                    defaultValue: "Submitting…",
                  })
                : t("dashboard:schoolAdmin.confirm.submit", {
                    defaultValue: "Confirm submission",
                  })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Payment history — this school's submissions with status + reasons.
// Dense table on desktop, stacked cards on mobile.
// ---------------------------------------------------------------------------

function PaymentHistory({
  submissions,
  loading,
}: {
  submissions: DirectorSubmission[];
  loading: boolean;
}) {
  const { t } = useTranslation(["dashboard", "common"]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
    >
      <SectionCard
        title={t("dashboard:schoolAdmin.history.title", {
          defaultValue: "Payment history",
        })}
        icon={History}
        bodyClassName="p-0 sm:p-0"
      >
        {loading ? (
          <div className="flex flex-col gap-2 p-4 sm:p-5">
            <SkeletonLine className="h-10 w-full" />
            <SkeletonLine className="h-10 w-full" />
            <SkeletonLine className="h-10 w-2/3" />
          </div>
        ) : submissions.length === 0 ? (
          <EmptyState
            icon={History}
            title={t("dashboard:schoolAdmin.history.emptyTitle", {
              defaultValue: "No purchases yet",
            })}
            body={t("dashboard:schoolAdmin.history.emptyBody", {
              defaultValue:
                "Use the calculator above to buy your first seats — every request and its review status appears here.",
            })}
          />
        ) : (
          <>
            {/* Desktop — dense table */}
            <div className="hidden sm:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="type-mono text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      {t("dashboard:schoolAdmin.history.colStatus", {
                        defaultValue: "Status",
                      })}
                    </TableHead>
                    <TableHead className="type-mono text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      {t("dashboard:schoolAdmin.history.colRequest", {
                        defaultValue: "Request",
                      })}
                    </TableHead>
                    <TableHead className="type-mono text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      {t("dashboard:schoolAdmin.history.colRef", {
                        defaultValue: "Ref",
                      })}
                    </TableHead>
                    <TableHead className="type-mono text-right text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      {t("dashboard:schoolAdmin.history.colTotal", {
                        defaultValue: "Total",
                      })}
                    </TableHead>
                    <TableHead className="type-mono text-right text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      {t("dashboard:schoolAdmin.history.colSubmitted", {
                        defaultValue: "Submitted",
                      })}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {submissions.map((s) => (
                    <SubmissionRows key={s._id} submission={s} />
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile — stacked rows */}
            <div className="flex flex-col gap-2 p-4 sm:hidden">
              {submissions.map((s, i) => (
                <motion.div
                  key={s._id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(i * 0.04, 0.3) }}
                  className="glass-soft rounded-2xl border border-white/5 px-3.5 py-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <SubmissionBadge submission={s} />
                    <span className="font-mono text-sm font-extrabold tabular-nums text-amber-300">
                      {fmtMoney(s.totalAmount)} ETB
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-bold">
                    {t("dashboard:schoolAdmin.history.requestLine", {
                      seats: s.seatCount,
                      months: s.durationMonths,
                      tier: s.tierUsed,
                      defaultValue:
                        "{{seats}} seats · {{months}} months · Tier {{tier}}",
                    })}
                  </p>
                  <p className="type-caption text-muted-foreground">
                    {t("dashboard:schoolAdmin.history.refLine", {
                      ref: s.transactionRef,
                      defaultValue: "ref {{ref}}",
                    })}{" "}
                    · {relativeTime(s.submittedAt)}
                  </p>
                  {s.rejectionReason && (
                    <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-rose-400/[0.06] px-2.5 py-1.5 text-[11px] text-rose-300/90">
                      <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
                      {s.rejectionReason}
                    </p>
                  )}
                </motion.div>
              ))}
            </div>
          </>
        )}
      </SectionCard>
    </motion.div>
  );
}

function SubmissionBadge({ submission: s }: { submission: DirectorSubmission }) {
  const { t } = useTranslation(["dashboard"]);
  return (
    <Badge
      className={cn(
        "gap-1 border font-mono text-[9px] font-bold uppercase",
        s.status === "pending" && "border-amber-400/30 bg-amber-400/10 text-amber-300",
        s.status === "approved" &&
          "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
        s.status === "rejected" && "border-rose-400/30 bg-rose-400/10 text-rose-300",
      )}
    >
      {s.status === "pending" && <Clock className="size-2.5" aria-hidden />}
      {s.status === "approved" && <CheckCircle2 className="size-2.5" aria-hidden />}
      {s.status === "rejected" && <XCircle className="size-2.5" aria-hidden />}
      {t(`dashboard:schoolAdmin.history.status.${s.status}`, {
        defaultValue: s.status,
      })}
    </Badge>
  );
}

/** One submission = one main row (+ rejection-reason row when present). */
function SubmissionRows({ submission: s }: { submission: DirectorSubmission }) {
  const { t } = useTranslation(["dashboard"]);
  return (
    <>
      <TableRow>
        <TableCell className="py-3">
          <SubmissionBadge submission={s} />
        </TableCell>
        <TableCell className="py-3">
          <p className="text-xs font-bold">
            {t("dashboard:schoolAdmin.history.requestLine", {
              seats: s.seatCount,
              months: s.durationMonths,
              tier: s.tierUsed,
              defaultValue: "{{seats}} seats · {{months}} months · Tier {{tier}}",
            })}
          </p>
        </TableCell>
        <TableCell className="py-3">
          <span className="font-mono text-[11px] text-muted-foreground">
            {s.transactionRef}
          </span>
        </TableCell>
        <TableCell className="py-3 text-right">
          <span className="font-mono text-sm font-extrabold tabular-nums text-amber-300">
            {fmtMoney(s.totalAmount)} ETB
          </span>
        </TableCell>
        <TableCell className="py-3 text-right">
          <span className="type-caption text-muted-foreground">
            {relativeTime(s.submittedAt)}
          </span>
        </TableCell>
      </TableRow>
      {s.rejectionReason && (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={5} className="py-0">
            <p className="flex items-start gap-1.5 pb-3 pt-1 text-[11px] text-rose-300/90">
              <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
              {s.rejectionReason}
            </p>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Create class — bottom-sheet wizard (details → review), same mutation and
// args as the old dialog: directorCreateClass({ name, gradeLevel, stream }).
// ---------------------------------------------------------------------------

function CreateClassSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { t } = useTranslation(["dashboard", "common"]);
  const friendlyError = useFriendlyError();
  const createClass = useMutation(api.schools.directorCreateClass);
  const [name, setName] = useState("");
  const [grade, setGrade] = useState<string>("9");
  const [stream, setStream] = useState<string>("natural");
  const [step, setStep] = useState<1 | 2>(1);
  const [creating, setCreating] = useState(false);

  const close = () => {
    onOpenChange(false);
    setStep(1);
  };

  const handleCreate = async () => {
    if (!name.trim()) {
      toast.error(
        t("dashboard:schoolAdmin.wizard.nameRequired", {
          defaultValue: "Class name is required.",
        }),
      );
      setStep(1);
      return;
    }
    setCreating(true);
    try {
      const result = await createClass({
        name: name.trim(),
        gradeLevel: Number(grade) as 9 | 10 | 11 | 12,
        stream: stream as "natural" | "social" | "common",
      });
      toast.success(
        t("dashboard:schoolAdmin.wizard.created", {
          code: result?.classCode ?? "",
          defaultValue: "Class created! Share code {{code}} with your students.",
        }),
        { duration: 9000 },
      );
      onOpenChange(false);
      setName("");
      setStep(1);
    } catch (e) {
      toast.error(
        friendlyError(
          e,
          t("dashboard:schoolAdmin.wizard.error", {
            defaultValue: "Could not create the class.",
          }),
        ),
      );
    } finally {
      setCreating(false);
    }
  };

  const canContinue = name.trim().length > 0;

  return (
    <Sheet open={open} onOpenChange={(v) => (v ? onOpenChange(true) : close())}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-5 pb-6 sm:px-6"
      >
        <SheetHeader className="text-left">
          <SheetTitle className="flex items-center gap-2">
            <Plus className="size-4 text-violet-300" aria-hidden />
            {t("dashboard:schoolAdmin.wizard.title", {
              defaultValue: "Create a class",
            })}
          </SheetTitle>
          <SheetDescription>
            {t("dashboard:schoolAdmin.wizard.desc", {
              defaultValue:
                "Students join with the auto-generated shareable code — they're pre-configured with the right grade and stream automatically.",
            })}
          </SheetDescription>
          {/* step dots */}
          <div className="mt-1 flex items-center gap-1.5" aria-hidden>
            {[1, 2].map((s) => (
              <span
                key={s}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  step === s ? "w-6 bg-amber-400" : "w-2.5 bg-muted",
                )}
              />
            ))}
            <span className="type-mono ml-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              {t("dashboard:schoolAdmin.wizard.stepOf", {
                n: step,
                total: 2,
                defaultValue: "step {{n}}/{{total}}",
              })}
            </span>
          </div>
        </SheetHeader>

        {step === 1 ? (
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="type-caption font-semibold text-muted-foreground">
                {t("dashboard:schoolAdmin.wizard.nameLabel", {
                  defaultValue: "Class name",
                })}
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("dashboard:schoolAdmin.wizard.namePlaceholder", {
                  defaultValue: "e.g. Grade 12 Natural — Section A",
                })}
                className="h-10 rounded-xl bg-white/5"
                autoFocus
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="type-caption font-semibold text-muted-foreground">
                  {t("dashboard:schoolAdmin.wizard.gradeLabel", {
                    defaultValue: "Grade",
                  })}
                </label>
                <Select value={grade} onValueChange={setGrade}>
                  <SelectTrigger className="h-10 cursor-pointer rounded-xl bg-white/5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[9, 10, 11, 12].map((g) => (
                      <SelectItem key={g} value={String(g)}>
                        {t("dashboard:schoolAdmin.wizard.gradeOption", {
                          g,
                          defaultValue: "Grade {{g}}",
                        })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="type-caption font-semibold text-muted-foreground">
                  {t("dashboard:schoolAdmin.wizard.streamLabel", {
                    defaultValue: "Stream",
                  })}
                </label>
                <Select value={stream} onValueChange={setStream}>
                  <SelectTrigger className="h-10 cursor-pointer rounded-xl bg-white/5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="natural">
                      {t("dashboard:schoolAdmin.wizard.streamNatural", {
                        defaultValue: "Natural",
                      })}
                    </SelectItem>
                    <SelectItem value="social">
                      {t("dashboard:schoolAdmin.wizard.streamSocial", {
                        defaultValue: "Social",
                      })}
                    </SelectItem>
                    <SelectItem value="common">
                      {t("dashboard:schoolAdmin.wizard.streamCommon", {
                        defaultValue: "Common",
                      })}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="ghost" className="cursor-pointer rounded-xl" onClick={close}>
                {t("common:actions.cancel", { defaultValue: "Cancel" })}
              </Button>
              <Button
                className="interactive-press cursor-pointer gap-2 rounded-xl"
                onClick={() => setStep(2)}
                disabled={!canContinue}
              >
                {t("common:actions.next", { defaultValue: "Next" })}
                <ChevronDown className="size-4 -rotate-90" aria-hidden />
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            <div className="glass-soft flex flex-col gap-2 rounded-xl px-3.5 py-3.5">
              <p className="flex items-center justify-between gap-3">
                <span className="type-caption text-muted-foreground">
                  {t("dashboard:schoolAdmin.wizard.nameLabel", {
                    defaultValue: "Class name",
                  })}
                </span>
                <span className="min-w-0 truncate text-sm font-bold">{name.trim()}</span>
              </p>
              <p className="flex items-center justify-between gap-3">
                <span className="type-caption text-muted-foreground">
                  {t("dashboard:schoolAdmin.wizard.gradeLabel", {
                    defaultValue: "Grade",
                  })}
                </span>
                <span className="font-mono text-xs font-bold">
                  {t("dashboard:schoolAdmin.wizard.gradeOption", {
                    g: grade,
                    defaultValue: "Grade {{g}}",
                  })}
                </span>
              </p>
              <p className="flex items-center justify-between gap-3">
                <span className="type-caption text-muted-foreground">
                  {t("dashboard:schoolAdmin.wizard.streamLabel", {
                    defaultValue: "Stream",
                  })}
                </span>
                <span className="font-mono text-xs font-bold capitalize">{stream}</span>
              </p>
            </div>
            <p className="flex items-start gap-1.5 text-[10px] text-muted-foreground/70">
              <Info className="mt-0.5 size-3 shrink-0" aria-hidden />
              {t("dashboard:schoolAdmin.wizard.reviewNote", {
                defaultValue:
                  "A unique 6-character share code is generated when the class is created.",
              })}
            </p>
            <div className="mt-1 flex justify-end gap-2">
              <Button
                variant="outline"
                className="cursor-pointer rounded-xl bg-white/5"
                onClick={() => setStep(1)}
                disabled={creating}
              >
                {t("common:actions.back", { defaultValue: "Back" })}
              </Button>
              <Button
                className="interactive-press cursor-pointer gap-2 rounded-xl"
                onClick={() => void handleCreate()}
                disabled={creating}
              >
                {creating ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Plus className="size-4" aria-hidden />
                )}
                {creating
                  ? t("dashboard:schoolAdmin.wizard.creating", {
                      defaultValue: "Creating…",
                    })
                  : t("dashboard:schoolAdmin.wizard.create", {
                      defaultValue: "Create class",
                    })}
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
