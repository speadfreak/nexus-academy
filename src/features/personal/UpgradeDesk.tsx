// ═══════════════════════════════════════════════════════════════════════
// UpgradeDesk — /upgrade (Wave 4 rebuild, MERIDIAN identity)
//
// Same backend contract as the old Upgrade page — nothing renamed, no new
// queries, PAYLOADS BYTE-IDENTICAL:
//
//   subscriptions.getEntitlements          { }  → where-you-are strip
//   subscriptions.getSubscriptionStatus    { }  → premium / trial state
//   manualPayments.getPaymentConfig        { }  → priceEtb · slaHours ·
//                                                 goodwillBonusHours ·
//                                                 telebirrNumber · telebirrName
//   manualPayments.getPricingOptions       { }  → monthlyPrice + presets
//   manualPayments.getMySubmissions        { }  → live status queue
//   paymentsDb.getMyPayments               { }  → merchant payment rows
//   affiliates.getMyPromoterPerk           { }  → promoter follower perk
//   marketing.validateDiscountCode         { code } — "skip"-gated
//
//   manualPayments.generateUploadUrl (action) → one-time Convex storage URL
//   → XHR upload with progress (image/* or .pdf, ≤10 MB)
//   → manualPayments.submitPaymentProof (action) with the EXACT payload:
//       { transactionRef, proofStorageId, method: "telebirr_personal",
//         discountCode?, durationMonths? | customMonths? }
//
// Status states exactly as the backend reports: pending (slaBreached flag →
// goodwill-hours apology), approved (admin vs "system:sms-auto" auto-verify),
// rejected (rejectionReason shown). No fake urgency: no countdowns, no
// scarcity — honest limits from src/lib/premium.ts and the 48-hour refund
// promise kept as plain text.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useAction, useQuery } from "convex/react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Gift,
  Info,
  Loader2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  Wallet,
  XCircle,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DashboardShell } from "@/components/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  EmptyState,
  PageHeader,
  ProgressBar,
  SectionCard,
  SkeletonLine,
} from "@/components/ds/app";
import { Reveal } from "@/components/ds";
import { clockTime, relativeTime } from "@/lib/dates";
import { useFriendlyError } from "@/lib/errors";
import { FREE_INCLUDED_IDS, PREMIUM_COMPARISON } from "@/lib/premium";
import { SUBSCRIPTION_DAYS } from "@/convex/constants";
import { cn } from "@/lib/utils";

// ── Local shapes (mirror the backend docs as consumed) ──────────────────

interface ManualSubmission {
  _id: string;
  expectedAmount: number;
  currency?: string;
  durationMonths?: number;
  customMonths?: number;
  method: string;
  transactionRef: string;
  proofStorageId: string;
  status: "pending" | "approved" | "rejected";
  submittedAt: number;
  reviewedAt?: number;
  reviewedBy?: string;
  rejectionReason?: string;
  slaBreached: boolean;
  goodwillBonusHoursApplied?: number;
}

interface MerchantPayment {
  _id: string;
  provider: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: number;
  providerTransactionId?: string;
}

interface PricingPreset {
  months: number;
  price: number;
  savingsPercent: number;
}

// ═══════════════════════════════════════════════════════════════════════
// UpgradeDesk
// ═══════════════════════════════════════════════════════════════════════

export default function UpgradeDesk() {
  const { t } = useTranslation(["settings", "common"]);
  const entitlements = useQuery(api.subscriptions.getEntitlements, {});
  const subscription = useQuery(api.subscriptions.getSubscriptionStatus, {});
  const paymentConfig = useQuery(api.manualPayments.getPaymentConfig, {});
  const pricingOptions = useQuery(api.manualPayments.getPricingOptions, {});
  const mySubmissions = useQuery(api.manualPayments.getMySubmissions, {}) as
    | ManualSubmission[]
    | undefined;
  const payments = useQuery(api.paymentsDb.getMyPayments, {}) as
    | MerchantPayment[]
    | undefined;

  return (
    <DashboardShell>
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <PageHeader
          eyebrow={t("settings:upgrade.eyebrow", {
            defaultValue: "membership · premium access",
          })}
          eyebrowIcon={Crown}
          title={t("settings:upgrade.title", {
            defaultValue: "Upgrade your learning",
          })}
          lede={t("settings:upgrade.lede", {
            defaultValue:
              "One payment unlocks the full Learnyx Academy ET 🇪🇹 experience for {{days}} days — manual TeleBirr transfer, reviewed by humans, never auto-renewed.",
            days: SUBSCRIPTION_DAYS,
          })}
        />

        <WhereYouAre entitlements={entitlements} subscription={subscription} />

        <FreeVsPremiumCard />

        <ManualPaymentSection
          priceEtb={paymentConfig?.priceEtb ?? 500}
          telebirrNumber={paymentConfig?.telebirrNumber ?? ""}
          telebirrName={paymentConfig?.telebirrName ?? ""}
          slaHours={paymentConfig?.slaHours ?? 24}
          goodwillHours={paymentConfig?.goodwillBonusHours ?? 24}
          submissions={mySubmissions ?? []}
          pricingPresets={pricingOptions?.presets ?? []}
          monthlyPrice={pricingOptions?.monthlyPrice ?? 500}
          currentPeriodEnd={subscription?.currentPeriodEnd ?? null}
          isPremium={subscription?.premiumAccess ?? false}
          isTrial={subscription?.status === "trial"}
          trialDaysRemaining={subscription?.trialDaysRemaining ?? 0}
        />

        <PaymentHistory submissions={mySubmissions} payments={payments} />
      </div>
    </DashboardShell>
  );
}

// ── Where you are — entitlements, honestly framed ───────────────────────

function whyUpgrade(e: {
  premiumAccess: boolean;
  tutorUsedToday: number;
  tutorDailyLimit: number;
  quizUsedThisWeekTotal: number;
}): string {
  if (e.premiumAccess) {
    return "Full premium access is unlocked — past exams, plans, and unlimited tutoring are all available. Enjoy!";
  }
  if (e.tutorUsedToday >= e.tutorDailyLimit) {
    return "You've used all your free tutor messages for today — upgrade for unlimited messages, grounded in your stream's curriculum.";
  }
  return "Free tier is active: browse the library, use the focus timer, and study with limited AI help. Upgrade for past exams, plans, and unlimited tutoring.";
}

function WhereYouAre({
  entitlements,
  subscription,
}: {
  entitlements:
    | {
        premiumAccess: boolean;
        tutorUsedToday: number;
        tutorDailyLimit: number;
        quizUsedThisWeekTotal: number;
      }
    | undefined;
  subscription:
    | { status?: string; trialDaysRemaining?: number; currentPeriodEnd?: number | null }
    | undefined;
}) {
  const { t } = useTranslation(["settings", "common"]);
  if (Array.isArray(entitlements)) return null;
  if (!entitlements) {
    return (
      <SectionCard title={t("settings:upgrade.whereTitle", { defaultValue: "Where you are right now" })}>
        <div className="flex flex-col gap-2 py-1">
          <SkeletonLine className="h-4 w-48" />
          <SkeletonLine className="h-3 w-full max-w-md" />
        </div>
      </SectionCard>
    );
  }

  const isTrial = subscription?.status === "trial";

  return (
    <Reveal>
      <div className="glass-panel flex items-start gap-3 rounded-2xl px-4 py-3.5 sm:px-5">
        <div
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-xl",
            entitlements.premiumAccess
              ? "bg-emerald-400/12 text-emerald-300"
              : "bg-amber-400/12 text-amber-300",
          )}
        >
          {entitlements.premiumAccess ? (
            <BadgeCheck className="size-4" aria-hidden />
          ) : (
            <Sparkles className="size-4" aria-hidden />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold tracking-tight">
            {entitlements.premiumAccess
              ? t("settings:upgrade.onPremium", { defaultValue: "You're on premium" })
              : t("settings:upgrade.whereYouAre", {
                  defaultValue: "Where you are right now",
                })}
          </p>
          <p className="type-caption mt-0.5 leading-5 text-muted-foreground">
            {whyUpgrade(entitlements)}
          </p>
          {isTrial && !entitlements.premiumAccess && (
            <p className="type-mono mt-1.5 text-[10px] text-muted-foreground">
              {t("settings:upgrade.trialLine", {
                defaultValue:
                  "Free trial · {{n}} active day(s) left — upgrading keeps everything open after it ends.",
                n: subscription?.trialDaysRemaining ?? 0,
              })}
            </p>
          )}
          {!entitlements.premiumAccess && (
            <p className="type-mono mt-1.5 text-[10px] text-muted-foreground">
              tutor: {entitlements.tutorUsedToday}/{entitlements.tutorDailyLimit} free messages today · quizzes this week:{" "}
              {entitlements.quizUsedThisWeekTotal}
            </p>
          )}
        </div>
      </div>
    </Reveal>
  );
}

// ── Free vs premium — rendered from the real limit constants ────────────

function FreeVsPremiumCard() {
  const { t } = useTranslation(["settings", "common"]);
  return (
    <SectionCard
      title={t("settings:upgrade.comparisonTitle", { defaultValue: "Free vs premium — shown exactly" })}
      icon={ShieldCheck}
      bodyClassName="p-0 sm:p-0"
      actions={
        <span className="type-mono hidden text-[10px] text-muted-foreground sm:block">
          {t("settings:upgrade.comparisonNote", {
            defaultValue: "limits enforced by the app",
          })}
        </span>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[540px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-white/[0.06]">
              <th className="type-caption px-4 py-2.5 text-left font-bold uppercase tracking-[0.15em] text-muted-foreground sm:px-5">
                {t("settings:upgrade.colFeature", { defaultValue: "feature" })}
              </th>
              <th className="type-caption px-4 py-2.5 text-left font-bold uppercase tracking-[0.15em] text-muted-foreground sm:px-5">
                {t("settings:upgrade.colFree", { defaultValue: "free" })}
              </th>
              <th className="type-caption flex items-center gap-1.5 bg-amber-400/[0.06] px-4 py-2.5 text-left font-bold uppercase tracking-[0.15em] text-amber-300 sm:px-5">
                <Crown className="size-3" aria-hidden />
                {t("settings:upgrade.colPremium", { defaultValue: "premium" })}
              </th>
            </tr>
          </thead>
          <tbody>
            {PREMIUM_COMPARISON.map((row) => (
              <tr key={row.id} className="border-b border-white/[0.04] last:border-0">
                <td className="px-4 py-3 font-medium text-foreground/90 sm:px-5">
                  {row.feature}
                </td>
                <td className="px-4 py-3 text-muted-foreground sm:px-5">
                  {FREE_INCLUDED_IDS.has(row.id) ? (
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="size-3.5 shrink-0 text-emerald-400/80" aria-hidden />
                      {row.free}
                    </span>
                  ) : (
                    row.free
                  )}
                </td>
                <td className="bg-amber-400/[0.04] px-4 py-3 text-foreground/90 sm:px-5">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 shrink-0 text-amber-300" aria-hidden />
                    {row.premium}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// ManualPaymentSection — plan picker, TeleBirr steps, proof form, status
// ═══════════════════════════════════════════════════════════════════════

function ManualPaymentSection({
  priceEtb,
  telebirrNumber,
  telebirrName,
  slaHours,
  goodwillHours,
  submissions,
  pricingPresets,
  monthlyPrice,
  currentPeriodEnd,
  isPremium,
  isTrial,
  trialDaysRemaining,
}: {
  priceEtb: number;
  telebirrNumber: string;
  telebirrName: string;
  slaHours: number;
  goodwillHours: number;
  submissions: ManualSubmission[];
  pricingPresets: PricingPreset[];
  monthlyPrice: number;
  currentPeriodEnd: number | null;
  isPremium: boolean;
  isTrial: boolean;
  trialDaysRemaining: number;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const friendlyError = useFriendlyError();
  const submitPaymentProof = useAction(api.manualPayments.submitPaymentProof);
  const generateUploadUrl = useAction(api.manualPayments.generateUploadUrl);

  const [transactionRef, setTransactionRef] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // ── Duration selection (presets from config + custom months) ──────────
  const [selectedMonths, setSelectedMonths] = useState(1); // default 1-month
  const [isCustom, setIsCustom] = useState(false);
  const [customMonths, setCustomMonths] = useState(3);

  const selectedPreset = pricingPresets.find((p) => p.months === selectedMonths);
  const computedPrice = isCustom
    ? monthlyPrice * customMonths
    : selectedPreset?.price ?? priceEtb;
  const effectiveMonths = isCustom ? customMonths : selectedMonths;
  const computedSavings = isCustom ? 0 : selectedPreset?.savingsPercent ?? 0;

  // End date calculation — stacks on top of the current period if premium.
  const endDate = useMemo(() => {
    const baseDate =
      currentPeriodEnd && currentPeriodEnd > Date.now()
        ? new Date(currentPeriodEnd)
        : new Date();
    const end = new Date(baseDate);
    end.setDate(end.getDate() + effectiveMonths * 30);
    return end;
  }, [currentPeriodEnd, effectiveMonths]);

  // Best-value preset = highest honest savings (no fake scarcity).
  const bestValueMonths = pricingPresets.reduce<PricingPreset | undefined>(
    (best, p) => (p.savingsPercent > (best?.savingsPercent ?? 0) ? p : best),
    undefined,
  )?.months;

  // ── Discount code — live validation, "skip"-gated query ────────────────
  const [discountInput, setDiscountInput] = useState("");
  const trimmedCode = discountInput.trim();
  // P6 promoter perk: if this user arrived via a promoter link whose promoter
  // has a follower-perk discount code attached, auto-suggest it at checkout.
  const promoterPerk = useQuery(api.affiliates.getMyPromoterPerk, {});
  const perkVisible =
    promoterPerk?.perkCode && trimmedCode.toUpperCase() !== promoterPerk.perkCode;
  const validateQuery = useQuery(
    api.marketing.validateDiscountCode,
    trimmedCode ? { code: trimmedCode } : "skip",
  );
  const validatedDiscount =
    validateQuery && "valid" in validateQuery && validateQuery.valid
      ? {
          code: trimmedCode.toUpperCase(),
          adjustedAmount: validateQuery.adjustedAmount!,
          discountType: validateQuery.discountType!,
          value: validateQuery.value!,
        }
      : null;
  const discountError =
    validateQuery && "valid" in validateQuery && !validateQuery.valid && trimmedCode
      ? validateQuery.reason ?? t("settings:upgrade.invalidCode", { defaultValue: "Invalid code." })
      : null;
  const validatingCode = validateQuery === undefined && trimmedCode.length > 0;

  // The effective price — discounted when a valid code is applied.
  const effectivePrice = validatedDiscount
    ? validatedDiscount.adjustedAmount
    : computedPrice;
  const savedAmount = computedPrice - effectivePrice;

  const latestSubmission = submissions[0];

  // ── File selection — image/* or .pdf, ≤10 MB (same limits as backend) ──
  const handleFile = useCallback(
    (next: File | null) => {
      if (
        next &&
        !next.type.startsWith("image/") &&
        next.type !== "application/pdf"
      ) {
        toast.error(
          t("settings:upgrade.fileTypeError", {
            defaultValue: "Only image or PDF files are accepted as proof.",
          }),
        );
        return;
      }
      if (next && next.size > 10 * 1024 * 1024) {
        toast.error(
          t("settings:upgrade.fileSizeError", {
            defaultValue: "File too large — maximum 10 MB.",
          }),
        );
        return;
      }
      setFile(next);
    },
    [t],
  );

  // ── Submit — upload URL → XHR (progress) → submitPaymentProof ──────────
  const handleSubmit = async () => {
    if (!file) {
      toast.error(
        t("settings:upgrade.needScreenshot", {
          defaultValue: "Upload a screenshot of your payment confirmation first.",
        }),
      );
      return;
    }
    if (transactionRef.trim().length < 3) {
      toast.error(
        t("settings:upgrade.needRef", {
          defaultValue:
            "Enter the transaction reference from your TeleBirr confirmation SMS.",
        }),
      );
      return;
    }
    setSubmitting(true);
    setUploadProgress(0);
    try {
      // Step 1 — get a one-time upload URL from Convex storage.
      const { url: uploadUrl } = await generateUploadUrl({});

      // Step 2 — upload the screenshot via XHR (for progress). Response
      // body contains the storageId.
      const storageId = await new Promise<string>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", uploadUrl);
        xhr.upload.addEventListener("progress", (e) => {
          if (e.lengthComputable) {
            const pct = Math.round((e.loaded / e.total) * 100);
            setUploadProgress(pct);
          }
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
            reject(new Error(`Upload returned HTTP ${xhr.status}.`));
          }
        });
        xhr.addEventListener("error", () => {
          reject(new Error("Upload failed (network error)."));
        });
        xhr.send(file);
      });

      // Step 3 — submit the payment proof. PAYLOAD BYTE-IDENTICAL to the
      // old page (method, discountCode, durationMonths | customMonths).
      await submitPaymentProof({
        transactionRef: transactionRef.trim(),
        proofStorageId: storageId,
        method: "telebirr_personal",
        discountCode: validatedDiscount ? validatedDiscount.code : undefined,
        durationMonths: isCustom ? undefined : effectiveMonths,
        customMonths: isCustom ? effectiveMonths : undefined,
      });

      toast.success(
        t("settings:upgrade.submittedToast", {
          defaultValue: "Payment proof submitted! An admin will review it shortly.",
        }),
      );
      setFile(null);
      setTransactionRef("");
      setDiscountInput("");
      setUploadProgress(0);
    } catch (error) {
      toast.error(
        friendlyError(
          error,
          t("settings:upgrade.submitFailed", {
            defaultValue: "Could not submit your payment proof.",
          }),
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const steps = [
    t("settings:upgrade.step1", {
      defaultValue:
        "Send {{amount}} ETB to the TeleBirr number above for {{months}} month(s) of premium.{{discount}}",
      amount: effectivePrice,
      months: effectiveMonths,
      discount:
        savedAmount > 0
          ? ` (${computedPrice} ETB minus your ${savedAmount} ETB discount.)`
          : "",
    }),
    t("settings:upgrade.step2", {
      defaultValue: "Screenshot the confirmation SMS you receive.",
    }),
    t("settings:upgrade.step3", {
      defaultValue: "Enter the transaction reference below (e.g. DHA1O2T6RN).",
    }),
    t("settings:upgrade.step4", {
      defaultValue:
        "Upload the screenshot and submit. An admin reviews it — usually within {{hours}} hours.",
      hours: slaHours,
    }),
  ];

  return (
    <SectionCard
      title={
        isPremium
          ? t("settings:upgrade.extendTitle", { defaultValue: "Extend your plan" })
          : t("settings:upgrade.payTitle", { defaultValue: "Manual payment · TeleBirr" })
      }
      icon={Wallet}
      actions={
        <span className="type-mono hidden text-[10px] text-muted-foreground sm:block">
          {t("settings:upgrade.payNote", {
            defaultValue: "personal transfer · reviewed by humans",
          })}
        </span>
      }
    >
      <div className="flex flex-col gap-6">
        {/* Trial bridge — honest, calm */}
        {isTrial && !isPremium && (
          <div className="flex items-start gap-2.5 rounded-xl border border-teal-400/20 bg-teal-400/[0.05] px-3.5 py-3">
            <Info className="mt-0.5 size-4 shrink-0 text-teal-300" aria-hidden />
            <p className="type-caption leading-5 text-muted-foreground">
              {t("settings:upgrade.trialBridge", {
                defaultValue:
                  "You're on a free trial with {{n}} active day(s) left. Upgrading now keeps every premium tool open after it ends — nothing resets.",
                n: trialDaysRemaining,
              })}
            </p>
          </div>
        )}

        {/* Plan duration picker */}
        <div>
          <p className="type-caption text-muted-foreground">
            {isPremium
              ? t("settings:upgrade.chooseExtend", {
                  defaultValue: "Choose how long to extend",
                })
              : t("settings:upgrade.choosePlan", {
                  defaultValue: "Choose your plan duration",
                })}
          </p>
          {pricingPresets.length === 0 ? (
            <EmptyState
              icon={Clock}
              title={t("settings:upgrade.noPresetsTitle", {
                defaultValue: "Pricing not available right now",
              })}
              body={t("settings:upgrade.noPresetsBody", {
                defaultValue:
                  "Plan pricing loads from the latest admin config. Check your connection and try again.",
              })}
              className="py-6"
            />
          ) : (
            <>
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {pricingPresets.map((preset) => {
                  const active = !isCustom && selectedMonths === preset.months;
                  return (
                    <button
                      key={preset.months}
                      type="button"
                      onClick={() => {
                        setSelectedMonths(preset.months);
                        setIsCustom(false);
                      }}
                      aria-pressed={active}
                      className={cn(
                        "interactive-press relative flex cursor-pointer flex-col items-center gap-1 rounded-xl border p-3.5 text-center transition-colors",
                        active
                          ? "border-amber-400/40 bg-amber-400/[0.08] shadow-[inset_0_0_0_1px_rgb(251,191,36/0.16)]"
                          : "border-border/60 bg-card/40 hover:border-amber-400/30 hover:bg-card/70",
                      )}
                    >
                      {bestValueMonths === preset.months && preset.savingsPercent > 0 && (
                        <span className="type-mono absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-emerald-300">
                          {t("settings:upgrade.bestValue", { defaultValue: "Best value" })}
                        </span>
                      )}
                      <span className="text-sm font-bold text-foreground">
                        {preset.months === 1
                          ? t("settings:upgrade.oneMonth", { defaultValue: "1 month" })
                          : t("settings:upgrade.nMonths", {
                              defaultValue: "{{n}} months",
                              n: preset.months,
                            })}
                      </span>
                      <span className="type-mono text-xs font-bold tabular-nums text-amber-300">
                        {preset.price} ETB
                      </span>
                      {preset.savingsPercent > 0 && (
                        <span className="type-mono text-[9px] text-emerald-300">
                          {t("settings:upgrade.savePercent", {
                            defaultValue: "Save {{n}}%",
                            n: preset.savingsPercent,
                          })}
                        </span>
                      )}
                    </button>
                  );
                })}
                {/* Custom months */}
                <button
                  type="button"
                  onClick={() => setIsCustom(true)}
                  aria-pressed={isCustom}
                  className={cn(
                    "interactive-press flex cursor-pointer flex-col items-center gap-1 rounded-xl border p-3.5 text-center transition-colors",
                    isCustom
                      ? "border-violet-400/40 bg-violet-400/[0.08] shadow-[inset_0_0_0_1px_rgb(251,191,36/0.0)]"
                      : "border-border/60 bg-card/40 hover:border-violet-400/30 hover:bg-card/70",
                  )}
                >
                  <span className="text-sm font-bold text-foreground">
                    {t("settings:upgrade.custom", { defaultValue: "Custom" })}
                  </span>
                  <span className="type-mono text-[9px] text-muted-foreground">
                    {t("settings:upgrade.pickMonths", { defaultValue: "pick months" })}
                  </span>
                </button>
              </div>

              {/* Custom months slider */}
              {isCustom && (
                <div className="mt-3 flex items-center gap-3 rounded-xl border border-violet-400/15 bg-violet-400/[0.05] p-3">
                  <span className="type-caption text-muted-foreground">
                    {t("settings:upgrade.monthsLabel", { defaultValue: "Months:" })}
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={24}
                    value={customMonths}
                    onChange={(e) => setCustomMonths(Number(e.target.value))}
                    className="h-1.5 flex-1 cursor-pointer accent-violet-400"
                    aria-label={t("settings:upgrade.monthsLabel", { defaultValue: "Months" })}
                  />
                  <span className="type-mono text-sm font-bold tabular-nums text-violet-300">
                    {customMonths}
                  </span>
                  <span className="type-mono text-xs text-muted-foreground">
                    = {monthlyPrice * customMonths} ETB
                  </span>
                </div>
              )}

              {/* End date — honest stacking explanation */}
              <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-border/50 bg-card/40 px-3.5 py-2.5">
                <Clock className="size-3.5 shrink-0 text-amber-300" aria-hidden />
                <p className="type-caption text-muted-foreground">
                  {isPremium
                    ? t("settings:upgrade.activeUntilExtend", {
                        defaultValue: "Your premium will be active until",
                      })
                    : t("settings:upgrade.activeUntil", {
                        defaultValue: "Premium active until",
                      })}{" "}
                  <span className="font-bold text-foreground">
                    {endDate.toLocaleDateString(undefined, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </span>
                  {isPremium && currentPeriodEnd && currentPeriodEnd > Date.now() && (
                    <span className="text-muted-foreground/60">
                      {" "}
                      {t("settings:upgrade.stackedNote", {
                        defaultValue:
                          "(stacked on top of your current plan — no time lost)",
                      })}
                    </span>
                  )}
                </p>
              </div>
            </>
          )}
        </div>

        {/* Pay-to panel + order summary */}
        <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
          {/* TeleBirr receiving details + numbered steps */}
          <div className="flex flex-col rounded-2xl border border-amber-400/20 bg-amber-400/[0.04] p-4 sm:p-5">
            <p className="type-mono text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
              {t("settings:upgrade.sendTo", { defaultValue: "send payment to" })}
            </p>
            <div className="mt-2.5 flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/12 text-amber-300">
                <Smartphone className="size-5" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                {telebirrNumber ? (
                  <>
                    <p className="type-mono text-lg font-bold tracking-tight text-foreground">
                      {telebirrNumber}
                    </p>
                    {telebirrName && (
                      <p className="type-caption text-muted-foreground">{telebirrName}</p>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {t("settings:upgrade.noNumber", {
                      defaultValue:
                        "Receiving number not configured yet. Ask the admin to set it in the Keys tab.",
                    })}
                  </p>
                )}
              </div>
              {telebirrNumber && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(telebirrNumber);
                    toast.success(
                      t("settings:upgrade.numberCopied", {
                        defaultValue: "Number copied to clipboard.",
                      }),
                    );
                  }}
                  aria-label={t("settings:upgrade.copyNumber", { defaultValue: "Copy number" })}
                  className="interactive-press flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border/60 bg-card/60 text-muted-foreground hover:text-foreground"
                >
                  <Copy className="size-3.5" aria-hidden />
                </button>
              )}
            </div>

            {/* Numbered instructions — clean stepper */}
            <ol className="mt-4 flex flex-col gap-3">
              {steps.map((text, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="type-mono mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-[10px] font-bold text-amber-300">
                    {i + 1}
                  </span>
                  <p className="type-caption leading-5 text-muted-foreground">{text}</p>
                </li>
              ))}
            </ol>
          </div>

          {/* Order summary */}
          <div className="rounded-2xl border border-border/60 bg-card/40 p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <div className="flex size-10 items-center justify-center rounded-xl bg-amber-400/12 text-amber-300">
                <Crown className="size-5" aria-hidden />
              </div>
              <div>
                <p className="text-sm font-bold tracking-tight">
                  {t("settings:upgrade.productName", {
                    defaultValue: "Learnyx Academy ET Premium",
                  })}
                </p>
                <p className="type-mono text-[10px] text-muted-foreground">
                  {t("settings:upgrade.productSub", {
                    defaultValue: "{{days}}-day access per month purchased",
                    days: SUBSCRIPTION_DAYS,
                  })}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              {validatedDiscount && (
                <span className="type-mono text-2xl font-bold tabular-nums text-muted-foreground line-through opacity-60">
                  {computedPrice}
                </span>
              )}
              <span className="type-h1 tabular-nums text-gradient">{effectivePrice}</span>
              <span className="type-mono text-sm text-muted-foreground">ETB</span>
              {validatedDiscount ? (
                <Badge className="border-0 bg-emerald-400/15 text-emerald-300">
                  {validatedDiscount.discountType === "percent"
                    ? `−${validatedDiscount.value}%`
                    : `−${validatedDiscount.value} ETB`}
                </Badge>
              ) : (
                computedSavings > 0 &&
                !isCustom && (
                  <Badge className="border-0 bg-emerald-400/15 text-emerald-300">
                    {t("settings:upgrade.savePercent", {
                      defaultValue: "Save {{n}}%",
                      n: computedSavings,
                    })}
                  </Badge>
                )
              )}
            </div>
            {validatedDiscount && savedAmount > 0 && (
              <p className="type-mono mt-1.5 text-[11px] text-emerald-300">
                {t("settings:upgrade.saveWithCode", {
                  defaultValue: "You save {{n}} ETB with code {{code}}",
                  n: savedAmount,
                  code: validatedDiscount.code,
                })}
              </p>
            )}
            <p className="type-mono mt-1 text-[10px] text-muted-foreground">
              {t("settings:upgrade.monthSummary", {
                defaultValue: "{{n}} month(s) of premium access",
                n: effectiveMonths,
              })}
            </p>
            <ul className="mt-4 flex flex-col gap-1.5">
              {[
                t("settings:upgrade.perkTutor", { defaultValue: "Unlimited AI tutor messages" }),
                t("settings:upgrade.perkQuizzes", {
                  defaultValue: "Unlimited quizzes + full score history",
                }),
                t("settings:upgrade.perkPlans", {
                  defaultValue: "AI study plans + calendar sync",
                }),
                t("settings:upgrade.perkExams", {
                  defaultValue: "Premium past exams + teacher guides",
                }),
              ].map((perk) => (
                <li key={perk} className="type-caption flex items-start gap-2 text-muted-foreground">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-amber-300" aria-hidden />
                  {perk}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Discount code — live validation */}
        <div className="rounded-2xl border border-border/60 bg-card/40 p-4 sm:p-5">
          <p className="type-mono text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
            {t("settings:upgrade.discountTitle", { defaultValue: "// discount code" })}
          </p>
          <p className="type-caption mt-1 text-muted-foreground">
            {t("settings:upgrade.discountBody", {
              defaultValue:
                "Got a promo or discount code from an admin or a friend? Enter it here to lower your payment amount.",
            })}
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Input
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value.toUpperCase())}
                placeholder={t("settings:upgrade.discountPlaceholder", {
                  defaultValue: "e.g. STUDY2026",
                })}
                className="h-10 rounded-xl bg-card/60 font-mono text-sm tracking-wider"
                disabled={submitting}
                autoCapitalize="characters"
                aria-label={t("settings:upgrade.discountTitle", { defaultValue: "Discount code" })}
              />
              {validatingCode && (
                <Loader2
                  className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
                  aria-hidden
                />
              )}
            </div>
            {discountInput.trim() && !validatingCode && (
              <div className="type-mono flex items-center gap-2 text-xs">
                {validatedDiscount ? (
                  <>
                    <CheckCircle2 className="size-4 text-emerald-300" aria-hidden />
                    <span className="text-emerald-300">
                      −
                      {validatedDiscount.discountType === "percent"
                        ? `${validatedDiscount.value}%`
                        : `${validatedDiscount.value} ETB`}
                    </span>
                  </>
                ) : discountError ? (
                  <>
                    <XCircle className="size-4 text-rose-300" aria-hidden />
                    <span className="text-rose-300">{discountError}</span>
                  </>
                ) : null}
              </div>
            )}
          </div>
          {perkVisible && promoterPerk?.perkCode && (
            <button
              type="button"
              onClick={() => setDiscountInput(promoterPerk.perkCode!)}
              className="interactive-press mt-2.5 flex w-full cursor-pointer items-center gap-2 rounded-xl border border-fuchsia-300/25 bg-fuchsia-300/[0.07] px-3 py-2.5 text-left transition-colors hover:bg-fuchsia-300/[0.12]"
            >
              <Gift className="size-4 shrink-0 text-fuchsia-300" aria-hidden />
              <span className="type-caption min-w-0 flex-1 leading-5 text-foreground/90">
                <span className="font-semibold text-fuchsia-200">{promoterPerk.promoterName}</span>{" "}
                {t("settings:upgrade.perkInvited", { defaultValue: "invited you — your follower code" })}{" "}
                <span className="type-mono font-bold text-fuchsia-200">{promoterPerk.perkCode}</span>{" "}
                {t("settings:upgrade.perkReady", {
                  defaultValue: "is ready. Tap to apply it.",
                })}
              </span>
              <span className="type-mono shrink-0 text-[10px] font-bold uppercase tracking-wider text-fuchsia-300">
                {t("settings:upgrade.perkApply", { defaultValue: "apply" })}
              </span>
            </button>
          )}
        </div>

        {/* Proof form */}
        <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
          <div className="flex flex-col gap-2">
            <Label className="type-caption font-semibold text-muted-foreground">
              {t("settings:upgrade.screenshotLabel", { defaultValue: "Payment screenshot" })}
            </Label>
            <ProofUploadArea file={file} onFile={handleFile} disabled={submitting} />
          </div>

          <div className="flex flex-col gap-2">
            <Label className="type-caption font-semibold text-muted-foreground">
              {t("settings:upgrade.refLabel", { defaultValue: "Transaction reference" })}
            </Label>
            <Input
              value={transactionRef}
              onChange={(e) => setTransactionRef(e.target.value)}
              placeholder={t("settings:upgrade.refPlaceholder", { defaultValue: "e.g. DHA1O2T6RN" })}
              className="h-10 rounded-xl bg-card/60 font-mono text-sm"
              disabled={submitting}
              aria-label={t("settings:upgrade.refLabel", { defaultValue: "Transaction reference" })}
            />
            <p className="type-caption text-[10px] text-muted-foreground">
              {t("settings:upgrade.refHint", {
                defaultValue:
                  "From your TeleBirr confirmation SMS — the alphanumeric code after \"የሂሳብ እንቅስቃሴ ቁጥርዎ\".",
              })}
            </p>

            <Button
              className="interactive-press mt-2 h-10 w-full cursor-pointer gap-2 rounded-xl"
              onClick={() => void handleSubmit()}
              disabled={submitting || !file || transactionRef.trim().length < 3}
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  {uploadProgress > 0 && uploadProgress < 100
                    ? t("settings:upgrade.uploading", {
                        defaultValue: "Uploading… {{n}}%",
                        n: uploadProgress,
                      })
                    : t("settings:upgrade.submitting", { defaultValue: "Submitting…" })}
                </>
              ) : (
                <>
                  <Upload className="size-4" aria-hidden />
                  {t("settings:upgrade.submitCta", {
                    defaultValue: "Submit payment proof",
                  })}
                </>
              )}
            </Button>

            {submitting && uploadProgress > 0 && uploadProgress < 100 && (
              <ProgressBar value={uploadProgress} tone="gold" />
            )}
          </div>
        </div>

        {/* Status card — exactly as the backend reports */}
        {latestSubmission && (
          <SubmissionStatusCard
            submission={latestSubmission}
            slaHours={slaHours}
            goodwillHours={goodwillHours}
          />
        )}

        {/* Renewal terms + 48-hour refund promise */}
        <div className="flex flex-col gap-2 rounded-xl border border-border/50 bg-card/40 px-4 py-3.5">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <p className="type-mono text-[10px] leading-5 text-muted-foreground">
              {t("settings:upgrade.renewalNote", {
                defaultValue:
                  "How renewal works: manual, never automatic. Your premium lasts {{n}} month(s) ({{d}} days) from the moment your payment is confirmed. When it ends, nothing is charged and nothing is lost — your streaks, notes and progress stay. {{price}} ETB is the full amount you pay; there are no hidden fees.",
                n: effectiveMonths,
                d: effectiveMonths * 30,
                price: effectivePrice,
              })}
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-400/70" aria-hidden />
            <p className="type-mono text-[10px] leading-5 text-muted-foreground">
              {t("settings:upgrade.refundNote", {
                defaultValue:
                  "48-hour refund promise: if something is wrong with your payment or access, contact the team from Settings → Help within 48 hours and we'll fix it, extend your access, or refund where appropriate — each case handled individually and fairly.",
              })}
            </p>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}

// ── Proof upload area — drag-and-drop or click to browse ────────────────

function ProofUploadArea({
  file,
  onFile,
  disabled,
}: {
  file: File | null;
  onFile: (f: File | null) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        onFile(e.dataTransfer.files?.[0] ?? null);
      }}
      className={cn(
        "flex flex-1 flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
        dragging ? "border-amber-400/60 bg-amber-400/[0.06]" : "border-border bg-card/30",
        disabled && "opacity-50",
      )}
    >
      <input
        id="payment-screenshot"
        type="file"
        accept="image/*,.pdf"
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        disabled={disabled}
      />
      {file ? (
        <div className="flex flex-col items-center gap-2">
          <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-400/12 text-emerald-300">
            <CheckCircle2 className="size-5" aria-hidden />
          </div>
          <p className="max-w-full truncate text-xs font-semibold">{file.name}</p>
          <p className="type-mono text-[10px] text-muted-foreground">
            {(file.size / 1024).toFixed(0)} KB
          </p>
          <button
            type="button"
            onClick={() => onFile(null)}
            disabled={disabled}
            className="type-caption cursor-pointer text-muted-foreground underline-offset-2 hover:text-rose-300 hover:underline"
          >
            {t("settings:upgrade.removeFile", { defaultValue: "Remove" })}
          </button>
        </div>
      ) : (
        <label
          htmlFor="payment-screenshot"
          className="flex cursor-pointer flex-col items-center gap-2"
        >
          <div className="flex size-10 items-center justify-center rounded-xl bg-amber-400/12 text-amber-300">
            <Upload className="size-5" aria-hidden />
          </div>
          <p className="text-xs font-semibold">
            {t("settings:upgrade.dropHere", { defaultValue: "Drop screenshot here" })}
          </p>
          <p className="type-caption text-[10px] text-muted-foreground">
            {t("settings:upgrade.orBrowse", { defaultValue: "or browse files" })} · image / PDF · ≤ 10 MB
          </p>
        </label>
      )}
    </div>
  );
}

// ── Submission status card — pending / approved / rejected, verbatim ────

function SubmissionStatusCard({
  submission,
  slaHours,
  goodwillHours,
}: {
  submission: ManualSubmission;
  slaHours: number;
  goodwillHours: number;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const isAutoApproved = submission.reviewedBy === "system:sms-auto";

  if (submission.status === "approved") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-start gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.06] p-4"
      >
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-300" aria-hidden />
        <div>
          <p className="text-sm font-bold text-emerald-300">
            {t("settings:upgrade.approvedTitle", {
              defaultValue: "Premium activated! 🎉",
            })}
          </p>
          <p className="type-caption mt-1 text-muted-foreground">
            {t("settings:upgrade.approvedBody", {
              defaultValue:
                "Your payment (ref: {{ref}}) was {{how}}. Premium is active for {{n}} month(s) ({{d}} days){{bonus}}.",
              ref: submission.transactionRef,
              how: isAutoApproved
                ? t("settings:upgrade.autoVerified", {
                    defaultValue: "auto-verified from your SMS",
                  })
                : t("settings:upgrade.adminConfirmed", {
                    defaultValue: "confirmed by an admin",
                  }),
              n: submission.durationMonths ?? 1,
              d: (submission.durationMonths ?? 1) * 30,
              bonus: submission.goodwillBonusHoursApplied
                ? ` + ${submission.goodwillBonusHoursApplied} ${t("settings:upgrade.bonusHoursSuffix", { defaultValue: "bonus hours (sorry for the wait!)" })}`
                : "",
            })}
          </p>
        </div>
      </motion.div>
    );
  }

  if (submission.status === "rejected") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-start gap-3 rounded-2xl border border-rose-400/25 bg-rose-400/[0.06] p-4"
      >
        <XCircle className="mt-0.5 size-5 shrink-0 text-rose-300" aria-hidden />
        <div>
          <p className="text-sm font-bold text-rose-300">
            {t("settings:upgrade.rejectedTitle", {
              defaultValue: "Submission not approved",
            })}
          </p>
          <p className="type-caption mt-1 text-muted-foreground">
            {t("settings:upgrade.rejectedBody", {
              defaultValue:
                "Your submission (ref: {{ref}}) was not approved.{{reason}} Please check your reference number and try again.",
              ref: submission.transactionRef,
              reason: submission.rejectionReason
                ? ` ${t("settings:upgrade.rejectedReason", {
                    defaultValue: "Reason: {{r}}",
                    r: submission.rejectionReason,
                  })}`
                : "",
            })}
          </p>
        </div>
      </motion.div>
    );
  }

  // Pending — with the SLA-breach goodwill apology
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "flex items-start gap-3 rounded-2xl border p-4",
        submission.slaBreached
          ? "border-amber-400/25 bg-amber-400/[0.06]"
          : "border-border/60 bg-card/40",
      )}
    >
      {submission.slaBreached ? (
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-300" aria-hidden />
      ) : (
        <Clock className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
      )}
      <div>
        <p
          className={cn(
            "text-sm font-bold",
            submission.slaBreached ? "text-amber-300" : "text-foreground",
          )}
        >
          {submission.slaBreached
            ? t("settings:upgrade.slaBreachedTitle", {
                defaultValue: "Your review is taking longer than expected — sorry! 🙏",
              })
            : t("settings:upgrade.pendingTitle", {
                defaultValue: "Payment proof submitted — awaiting review",
              })}
        </p>
        <p className="type-caption mt-1 text-muted-foreground">
          {submission.slaBreached
            ? t("settings:upgrade.slaBreachedBody", {
                defaultValue:
                  "We're sorry for the delay. You'll get an extra {{n}} hours of premium once confirmed, as an apology. Thank you for your patience.",
                n: goodwillHours,
              })
            : t("settings:upgrade.pendingBody", {
                defaultValue:
                  "Usually confirmed within {{hours}} hours. If an SMS auto-verification is set up, it may be confirmed within minutes of your transfer.",
                hours: slaHours,
              })}
        </p>
      </div>
    </motion.div>
  );
}

// ── Payment history — manual submissions + merchant payment rows ────────

function PaymentHistory({
  submissions,
  payments,
}: {
  submissions: ManualSubmission[] | undefined;
  payments: MerchantPayment[] | undefined;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const loading = submissions === undefined && payments === undefined;
  const empty =
    !loading &&
    (submissions?.length ?? 0) === 0 &&
    (payments?.length ?? 0) === 0;

  const manualRows = submissions ?? [];
  const merchantRows = (payments ?? []).slice(0, 5);

  return (
    <SectionCard
      title={t("settings:upgrade.historyTitle", { defaultValue: "Payment history" })}
      icon={Wallet}
      bodyClassName={loading ? "" : "p-4 sm:p-5"}
    >
      {loading ? (
        <div className="flex flex-col gap-2 py-1">
          <SkeletonLine className="h-12 w-full rounded-xl" />
          <SkeletonLine className="h-12 w-full rounded-xl" />
        </div>
      ) : empty ? (
        <EmptyState
          icon={Wallet}
          title={t("settings:upgrade.noPayments", { defaultValue: "No payments yet" })}
          body={t("settings:upgrade.noPaymentsBody", {
            defaultValue:
              "When you submit a TeleBirr payment proof, its live status shows up here.",
          })}
          className="py-6"
        />
      ) : (
        <div className="flex flex-col gap-3">
          {manualRows.length > 0 && (
            <div className="flex flex-col gap-1.5">
              {manualRows.map((sub) => (
                <div
                  key={sub._id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/40 bg-card/40 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <Wallet className="size-3.5 shrink-0 text-amber-300" aria-hidden />
                      {sub.method === "telebirr_personal"
                        ? t("settings:upgrade.telebirrMethod", { defaultValue: "TeleBirr" })
                        : t("settings:upgrade.manualMethod", { defaultValue: "Manual" })}
                      {" · "}
                      {sub.expectedAmount} ETB
                      {(sub.durationMonths ?? sub.customMonths) ? (
                        <span className="type-mono text-[10px] font-normal text-muted-foreground">
                          · {sub.customMonths ?? sub.durationMonths}{" "}
                          {t("settings:upgrade.monthsShort", { defaultValue: "mo" })}
                        </span>
                      ) : null}
                    </p>
                    <p className="type-mono truncate text-[10px] text-muted-foreground">
                      ref: {sub.transactionRef} · {relativeTime(sub.submittedAt)} ·{" "}
                      {clockTime(sub.submittedAt)}
                    </p>
                  </div>
                  <Badge
                    className={cn(
                      "type-mono shrink-0 text-[10px]",
                      sub.status === "approved" && "border-0 bg-emerald-400/12 text-emerald-300",
                      sub.status === "pending" && "border-0 bg-amber-400/12 text-amber-300",
                      sub.status === "rejected" && "border-0 bg-rose-400/12 text-rose-300",
                    )}
                  >
                    {sub.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}

          {merchantRows.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <p className="type-mono text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground/70">
                {t("settings:upgrade.merchantRows", {
                  defaultValue: "merchant payments (legacy)",
                })}
              </p>
              {merchantRows.map((p) => (
                <div
                  key={p._id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/30 bg-card/30 px-3.5 py-2"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <Wallet className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                      {p.provider === "telebirr" ? "TeleBirr" : "M-Pesa"} · {p.amount} {p.currency}
                    </p>
                    <p className="type-mono truncate text-[10px] text-muted-foreground">
                      {relativeTime(p.createdAt)} · {clockTime(p.createdAt)}
                    </p>
                  </div>
                  <Badge
                    className={cn(
                      "type-mono shrink-0 text-[10px]",
                      p.status === "completed" && "border-0 bg-emerald-400/12 text-emerald-300",
                      p.status === "pending" && "border-0 bg-amber-400/12 text-amber-300",
                      p.status === "failed" && "border-0 bg-rose-400/12 text-rose-300",
                    )}
                  >
                    {p.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}
