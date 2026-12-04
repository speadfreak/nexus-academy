// Admin Command OS — styled confirmation dialog for destructive actions.
//
// Every destructive admin action (delete content, reject payments, remove
// admins, delete promoters…) must require explicit user confirmation —
// same behavior contract as the legacy window.confirm flows, with honest
// copy that states WHAT is deleted and that it CANNOT be undone.

import type { LucideIcon } from "lucide-react";
import { AlertTriangle, Loader2, ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

export interface AdminConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** danger (rose) for irreversible deletes, warn (amber) for rejections. */
  tone?: "danger" | "warn";
  icon?: LucideIcon;
  title: string;
  /** The honest consequence line — say what is lost and that it can't be undone. */
  description: ReactNode;
  /** Optional mono detail block (ids, amounts, references). */
  detail?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** While the mutation is in flight — the confirm button spins and blocks. */
  busy?: boolean;
  onConfirm: () => void;
}

export function AdminConfirmDialog({
  open,
  onOpenChange,
  tone = "danger",
  icon: Icon,
  title,
  description,
  detail,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  busy = false,
  onConfirm,
}: AdminConfirmDialogProps) {
  const ToneIcon = Icon ?? (tone === "danger" ? ShieldAlert : AlertTriangle);
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // Block dismissal while the action is in flight so the admin can't
        // close the dialog mid-mutation.
        if (busy) return;
        onOpenChange(next);
      }}
    >
      <AlertDialogContent className="cmdos-dark-scope max-w-md rounded-2xl border-[var(--cmdos-line-strong)] bg-[var(--cmdos-bg-1)]">
        <AlertDialogHeader>
          <div className="flex items-start gap-3">
            <span
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-xl",
                tone === "danger"
                  ? "bg-rose-400/10 text-rose-300"
                  : "bg-amber-400/10 text-amber-300",
              )}
            >
              <ToneIcon className="size-5" />
            </span>
            <div className="min-w-0">
              <AlertDialogTitle className="text-base font-extrabold tracking-tight">
                {title}
              </AlertDialogTitle>
              <AlertDialogDescription className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                {description}
              </AlertDialogDescription>
            </div>
          </div>
        </AlertDialogHeader>
        {detail && (
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5 font-mono text-[11px] leading-relaxed text-muted-foreground">
            {detail}
          </div>
        )}
        <AlertDialogFooter className="gap-2 sm:gap-2">
          <AlertDialogCancel className="cursor-pointer rounded-xl">
            {cancelLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              // Keep the dialog mounted while busy — the parent closes it
              // after the mutation resolves.
              e.preventDefault();
              onConfirm();
            }}
            disabled={busy}
            className={cn(
              "cursor-pointer rounded-xl font-semibold",
              tone === "danger"
                ? "bg-rose-500 text-white hover:bg-rose-500/90"
                : "bg-amber-500 text-black hover:bg-amber-500/90",
            )}
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
