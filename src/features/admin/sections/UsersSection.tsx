// Admin Command OS — People · Users directory (Wave 6 rebuild).
//
// Rebuilt on the shared AdminTable primitive: sortable columns, client-side
// search + pagination, honest loading/empty states. The Convex contract is
// IDENTICAL to the legacy section — same query, same mutation, same
// confirmation dialog flow:
//   · api.adminCenter.listUsers        (skip-gated on adminAccess)
//   · api.adminCenter.setUserPremium   (activate | expire | cancel)
// The premium-change dialog keeps the legacy behavior: the admin must pick
// an action inside the dialog and confirm it before anything is sent.

import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Crown,
  Loader2,
  Search,
  Users,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { AdminFilterChip, AdminTable, type AdminColumn } from "../AdminTable";

type AdminUser = FunctionReturnType<typeof api.adminCenter.listUsers>[number];

const SUB_STATUS_TONES: Record<string, string> = {
  trial: "border-sky-400/20 bg-sky-400/[0.08] text-sky-300",
  active: "border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-300",
  expired: "border-amber-400/20 bg-amber-400/[0.08] text-amber-300",
  canceled: "border-rose-400/25 bg-rose-400/[0.09] text-rose-300",
  none: "border-white/10 bg-white/[0.04] text-muted-foreground",
};

const FILTERS = ["all", "trial", "active", "expired", "none"] as const;

export function UsersSection({ adminAccess }: { adminAccess: boolean }) {
  const { t } = useTranslation();
  // Contract preserved from AdminUsersSection — now explicitly skip-gated so
  // the query can never run for non-admins (matches the legacy structural
  // gate AND the KeysTabContent gating idiom).
  const users = useQuery(api.adminCenter.listUsers, adminAccess ? undefined : "skip");
  const setUserPremium = useMutation(api.adminCenter.setUserPremium);
  const [userQuery, setUserQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<(typeof FILTERS)[number]>("all");
  const [premiumAction, setPremiumAction] = useState<{
    userId: string;
    action: "activate" | "expire" | "cancel";
  } | null>(null);
  const [acting, setActing] = useState(false);

  const filteredUsers = useMemo(() => {
    const q = userQuery.trim().toLowerCase();
    return (
      users?.filter((u) => {
        if (statusFilter !== "all" && (u.subscriptionStatus ?? "none") !== statusFilter)
          return false;
        if (!q) return true;
        return (
          (u.email ?? "").toLowerCase().includes(q) ||
          (u.name ?? "").toLowerCase().includes(q) ||
          (u.displayName ?? "").toLowerCase().includes(q)
        );
      }) ?? []
    );
  }, [users, userQuery, statusFilter]);

  const handlePremiumAction = async () => {
    if (!premiumAction || acting) return;
    setActing(true);
    try {
      await setUserPremium({
        userId: premiumAction.userId as never,
        action: premiumAction.action,
      });
      toast.success(
        premiumAction.action === "activate"
          ? t("admin:users.activated", { defaultValue: "Premium activated for this user." })
          : premiumAction.action === "expire"
            ? t("admin:users.expired", { defaultValue: "Premium expired for this user." })
            : t("admin:users.canceled", { defaultValue: "Subscription canceled for this user." }),
      );
      setPremiumAction(null);
    } catch {
      toast.error(t("admin:users.actionFailed", { defaultValue: "Action failed." }));
    } finally {
      setActing(false);
    }
  };

  const columns: AdminColumn<AdminUser>[] = useMemo(
    () => [
      {
        key: "user",
        header: t("admin:users.col.user", { defaultValue: "User" }),
        sortable: true,
        sortValue: (u) => (u.displayName ?? u.name ?? u.email ?? "").toLowerCase(),
        cell: (u) => (
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-foreground">
              {u.displayName ?? u.name ?? "Guest"}
              {u.isAnonymous && (
                <span className="ml-1.5 font-mono text-[9px] text-muted-foreground">
                  {t("admin:users.anonymous", { defaultValue: "anonymous" })}
                </span>
              )}
            </p>
            <p className="truncate font-mono text-[10px] text-muted-foreground">
              {u.email ?? t("admin:users.noEmail", { defaultValue: "no email" })}
            </p>
          </div>
        ),
      },
      {
        key: "stream",
        header: t("admin:users.col.stream", { defaultValue: "Stream" }),
        hideBelow: "lg",
        cell: (u) => (
          <span className="font-mono text-[11px] text-muted-foreground">{u.stream ?? "—"}</span>
        ),
      },
      {
        key: "subscription",
        header: t("admin:users.col.subscription", { defaultValue: "Subscription" }),
        sortable: true,
        sortValue: (u) => u.subscriptionStatus,
        cell: (u) => (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider",
              SUB_STATUS_TONES[u.subscriptionStatus] ?? SUB_STATUS_TONES.none,
            )}
          >
            {u.subscriptionStatus}
            {u.subscriptionStatus === "trial"
              ? ` · ${u.trialActiveDays}/${u.freeTrialDays}`
              : ""}
          </span>
        ),
      },
      {
        key: "usage",
        header: t("admin:users.col.usage", { defaultValue: "Usage" }),
        sortable: true,
        sortValue: (u) => u.usage.xp,
        hideBelow: "md",
        cell: (u) => (
          <div>
            <p className="font-mono text-[10px] tabular-nums text-muted-foreground">
              {u.usage.studyHours} h · {u.usage.sessions} sess · {u.usage.quizzes} quiz
            </p>
            <p className="font-mono text-[10px] font-bold tabular-nums text-primary">
              {u.usage.xp} XP
            </p>
          </div>
        ),
      },
      {
        key: "lastActive",
        header: t("admin:users.col.lastActive", { defaultValue: "Last active" }),
        sortable: true,
        sortValue: (u) => u.usage.lastActiveAt,
        hideBelow: "sm",
        cell: (u) => (
          <span className="font-mono text-[10px] text-muted-foreground">
            {u.usage.lastActiveAt
              ? relativeTime(u.usage.lastActiveAt)
              : t("admin:users.never", { defaultValue: "never" })}
          </span>
        ),
      },
      {
        key: "actions",
        header: "",
        align: "right",
        cell: (u) => (
          <PremiumDialog
            u={u}
            premiumAction={premiumAction}
            setPremiumAction={setPremiumAction}
            acting={acting}
            onConfirm={() => void handlePremiumAction()}
            trigger={
              <Button
                variant="outline"
                size="sm"
                className="h-7 cursor-pointer rounded-lg bg-white/[0.04] font-mono text-[10px]"
              >
                <Crown className="size-3" />
                {t("admin:users.manage", { defaultValue: "Manage" })}
              </Button>
            }
          />
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [premiumAction, acting, statusFilter],
  );

  return (
    <AdminTable<AdminUser>
      columns={columns}
      rows={filteredUsers}
      rowKey={(u) => u._id}
      loading={users === undefined}
      emptyIcon={userQuery || statusFilter !== "all" ? Search : Users}
      emptyTitle={t("admin:users.emptyTitle", { defaultValue: "No users match" })}
      emptyHint={
        userQuery || statusFilter !== "all"
          ? t("admin:users.emptyFiltered", { defaultValue: "Try a different search or clear the status filter." })
          : t("admin:users.emptyAll", { defaultValue: "New signups will appear here." })
      }
      search={userQuery}
      onSearchChange={setUserQuery}
      searchPlaceholder={t("admin:users.searchPlaceholder", { defaultValue: "Search users…" })}
      pageSize={10}
      initialSort={{ key: "user", dir: "asc" }}
      toolbar={
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <AdminFilterChip key={f} active={statusFilter === f} onClick={() => setStatusFilter(f)}>
              {f}
            </AdminFilterChip>
          ))}
        </div>
      }
      footerNote={
        users !== undefined ? (
          <span className="font-mono text-[10px] text-muted-foreground/60">
            {t("admin:users.shownOf", {
              defaultValue: "{{filtered}} of {{total}} accounts shown",
              filtered: filteredUsers.length,
              total: users.length,
            })}
          </span>
        ) : null
      }
    />
  );
}

/* ── Premium manage dialog — flow preserved from the legacy section ──── */

function PremiumDialog({
  u,
  premiumAction,
  setPremiumAction,
  acting,
  onConfirm,
  trigger,
}: {
  u: AdminUser;
  premiumAction: { userId: string; action: "activate" | "expire" | "cancel" } | null;
  setPremiumAction: (v: { userId: string; action: "activate" | "expire" | "cancel" } | null) => void;
  acting: boolean;
  onConfirm: () => void;
  trigger: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent className="cmdos-dark-scope max-w-md rounded-2xl border-[var(--cmdos-line-strong)] bg-[var(--cmdos-bg-1)]">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("admin:users.premiumTitle", { defaultValue: "Manage premium access" })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-semibold">
              {u.displayName ?? u.name ?? u.email ?? t("admin:users.thisUser", { defaultValue: "This user" })}
            </span>{" "}
            {t("admin:users.currently", { defaultValue: "is currently" })}{" "}
            <span className="font-semibold">{u.subscriptionStatus}</span>
            {u.subscriptionStatus === "trial"
              ? ` · ${u.trialActiveDays}/${u.freeTrialDays} ${t("admin:users.trialDays", { defaultValue: "trial days used" })}`
              : ""}
            .
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-2">
          <Button
            variant="outline"
            className="cursor-pointer justify-start rounded-xl bg-white/[0.04]"
            onClick={() => setPremiumAction({ userId: u._id, action: "activate" })}
          >
            <CheckCircle2 className="size-4 text-emerald-300" />
            {t("admin:users.activate", { defaultValue: "Activate premium (30 days)" })}
          </Button>
          <Button
            variant="outline"
            className="cursor-pointer justify-start rounded-xl bg-white/[0.04]"
            onClick={() => setPremiumAction({ userId: u._id, action: "expire" })}
          >
            <AlertTriangle className="size-4 text-amber-300" />
            {t("admin:users.expire", { defaultValue: "Expire premium now" })}
          </Button>
          <Button
            variant="outline"
            className="cursor-pointer justify-start rounded-xl bg-white/[0.04]"
            onClick={() => setPremiumAction({ userId: u._id, action: "cancel" })}
          >
            <XCircle className="size-4 text-rose-300" />
            {t("admin:users.cancelSub", { defaultValue: "Cancel subscription" })}
          </Button>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel className="cursor-pointer rounded-xl">
            {t("admin:common.close", { defaultValue: "Close" })}
          </AlertDialogCancel>
          {premiumAction?.userId === u._id && (
            <AlertDialogAction
              className="cursor-pointer rounded-xl"
              disabled={acting}
              onClick={(e) => {
                e.preventDefault();
                onConfirm();
              }}
            >
              {acting ? <Loader2 className="size-4 animate-spin" /> : null}
              {t("admin:common.confirm", { defaultValue: "Confirm" })}
              <ChevronRight className="size-4" />
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
