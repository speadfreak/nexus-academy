// Admin Command OS — Systems · Platform status (Wave 6 rebuild).
//
// Extracted from the legacy Admin.tsx system tab with the SAME contract:
//   · api.adminCenter.getSystemStatus (skip-gated on adminAccess)
//   · api.github.verifyGithubConnection (action — auto-checks once on
//     mount exactly like the legacy `tab === "system"` effect; re-check
//     stays manual. NOT a polling loop.)
// Restyled with SectionHeader + cmdos panels.

import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { useAction, useQuery } from "convex/react";
import { AlertTriangle, CheckCircle2, Globe, Loader2, Lock, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeader, LoadingPanel } from "@/components/admin/cmdos/kit";

type GithubStatus = {
  configured: boolean;
  valid: boolean;
  login: string | null;
  repos: { fullName: string; private: boolean; pushedAt: string | null }[];
  error: string | null;
};

export function SystemSection({ adminAccess }: { adminAccess: boolean }) {
  const { t } = useTranslation();
  const system = useQuery(
    api.adminCenter.getSystemStatus,
    adminAccess ? undefined : "skip",
  );
  const verifyGithub = useAction(api.github.verifyGithubConnection);
  const [githubStatus, setGithubStatus] = useState<GithubStatus | null>(null);
  const [checkingGithub, setCheckingGithub] = useState(false);

  const runGithubCheck = async () => {
    setCheckingGithub(true);
    try {
      const r = await verifyGithub();
      setGithubStatus(r as GithubStatus);
    } catch (error) {
      setGithubStatus({
        configured: true,
        valid: false,
        login: null,
        repos: [],
        error: error instanceof Error ? error.message : t("admin:system.checkFailed", { defaultValue: "Connection check failed." }),
      });
    } finally {
      setCheckingGithub(false);
    }
  };

  // Legacy behavior preserved: auto-run once when the tab opens.
  useEffect(() => {
    if (adminAccess && githubStatus === null && !checkingGithub) void runGithubCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminAccess]);

  if (system === undefined)
    return <LoadingPanel label={t("admin:system.loading", { defaultValue: "Loading system status" })} />;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* GitHub connection */}
      <div className="cmdos-panel p-5">
        <SectionHeader
          eyebrow={t("admin:system.eyebrow", { defaultValue: "systems · connections" })}
          title={t("admin:system.githubTitle", { defaultValue: "GitHub connection" })}
          description={t("admin:system.githubDescription", {
            defaultValue: "Live check of the GITHUB_TOKEN used by the platform's GitHub sync.",
          })}
          actions={
            <Button
              variant="outline"
              size="sm"
              className="cursor-pointer rounded-lg bg-white/[0.04]"
              onClick={() => void runGithubCheck()}
              disabled={checkingGithub}
            >
              {checkingGithub ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
              {t("admin:system.recheck", { defaultValue: "Re-check" })}
            </Button>
          }
        />
        {checkingGithub && githubStatus === null ? (
          <div className="mt-4 flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> {t("admin:system.checkingGithub", { defaultValue: "Checking GitHub…" })}
          </div>
        ) : !githubStatus ? (
          <p className="mt-4 py-6 text-sm text-muted-foreground">
            {t("admin:system.clickRecheck", { defaultValue: "Click re-check to test the token." })}
          </p>
        ) : !githubStatus.configured ? (
          <div className="mt-4 rounded-xl bg-amber-400/10 px-4 py-3 text-sm leading-6 text-amber-200">{githubStatus.error}</div>
        ) : !githubStatus.valid ? (
          <div className="mt-4 rounded-xl bg-rose-400/10 px-4 py-3 text-sm leading-6 text-rose-200">{githubStatus.error}</div>
        ) : (
          <div className="mt-4">
            <p className="flex items-center gap-2 text-sm text-foreground">
              <CheckCircle2 className="size-4 text-emerald-300" />
              {t("admin:system.connectedAs", { defaultValue: "Connected as" })}{" "}
              <span className="font-mono font-bold">@{githubStatus.login}</span>
            </p>
            {githubStatus.repos.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {githubStatus.repos.map((r) => (
                  <Badge key={r.fullName} variant="outline" className="gap-1 font-mono text-[10px] text-muted-foreground">
                    {r.private ? <Lock className="size-3 text-emerald-300" /> : <Globe className="size-3 text-amber-300" />} {r.fullName}
                  </Badge>
                ))}
              </div>
            )}
            <p className="mt-2 font-mono text-[10px] text-muted-foreground">
              {t("admin:system.tokenScope", {
                defaultValue: "token scope: repo access · {{count}} repos visible",
                count: githubStatus.repos.length,
              })}
            </p>
          </div>
        )}
      </div>

      {/* System status */}
      <div className="cmdos-panel p-5">
        <SectionHeader
          title={t("admin:system.statusTitle", { defaultValue: "System status" })}
          description={t("admin:system.statusDescription", {
            defaultValue: "Read-only view of which keys are configured. Add or fix them in the Keys tab.",
          })}
        />
        <div className="mt-4 grid gap-1.5 sm:grid-cols-2">
          {system.keys.map((k) => (
            <div key={k.key} className="flex items-center justify-between rounded-xl bg-white/4 px-3.5 py-2.5">
              <span className="font-mono text-[11px] text-muted-foreground">{k.key}</span>
              {k.configured ? (
                <span className="flex items-center gap-1.5 font-mono text-[10px] text-emerald-300">
                  <CheckCircle2 className="size-3.5" /> {t("admin:system.configured", { defaultValue: "configured" })}
                </span>
              ) : (
                <span className="flex items-center gap-1.5 font-mono text-[10px] text-amber-300">
                  <AlertTriangle className="size-3.5" /> {t("admin:system.missing", { defaultValue: "missing" })}
                </span>
              )}
            </div>
          ))}
        </div>
        {system.convexUrl && (
          <p className="mt-4 truncate font-mono text-[10px] text-muted-foreground">
            convex url: {system.convexUrl}
          </p>
        )}
      </div>
    </div>
  );
}
