// Admin Command OS — Keys · API keys & integrations (Wave 6 rebuild).
//
// Extracted verbatim-in-contract from the legacy Admin.tsx KeysTabContent:
//   · api.configKeys.getKeyStatusesByCategory   (skip-gated on adminAccess)
//   · api.configKeys.listCustomKeys             (skip-gated on adminAccess)
//   · api.configKeys.getBackendVersion          (error-safe probe, admin-gated)
//   · api.configKeys.setKey / deleteKey
// Restyled onto the cmdos panel kit, plus ONE new card at the top: the
// multi-language master toggle (MULTI_LANGUAGE_ENABLED config key) — the
// legacy flow edited this by hand-typing the key in this very tab; the card
// exposes the same api.configKeys.setKey call behind a confirmation dialog
// so the platform-wide effect is explicit. No new backend functions.

import { api } from "@/convex/_generated/api";
import { useConvex, useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Languages,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { AdminConfirmDialog } from "../AdminConfirmDialog";
import { LoadingPanel } from "@/components/admin/cmdos/kit";

const LANGUAGE_KEY = "MULTI_LANGUAGE_ENABLED";

export function KeysSection({ adminAccess }: { adminAccess: boolean }) {
  const { t } = useTranslation();
  // ── Legacy contract (identical queries, identical skip gating) ──────
  const categories = useQuery(
    api.configKeys.getKeyStatusesByCategory,
    adminAccess ? undefined : "skip",
  );
  const customKeys = useQuery(
    api.configKeys.listCustomKeys,
    adminAccess ? undefined : "skip",
  );
  const setKey = useMutation(api.configKeys.setKey);
  const deleteKey = useMutation(api.configKeys.deleteKey);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customValue, setCustomValue] = useState("");
  const [customSaving, setCustomSaving] = useState(false);

  // Backend version probe (error-safe) — identical to the legacy probe.
  const convex = useConvex();
  const [backendOutdated, setBackendOutdated] = useState<boolean | null>(null);
  useEffect(() => {
    if (!adminAccess) return;
    let cancelled = false;
    convex
      .query(api.configKeys.getBackendVersion)
      .then((data) => {
        if (!cancelled) setBackendOutdated((data as { version?: number })?.version !== undefined ? (data as { version: number }).version < 3 : false);
      })
      .catch(() => {
        if (!cancelled) setBackendOutdated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [convex, adminAccess]);

  // ── Language master toggle (public read — same data the switcher gate
  //    uses; write goes through the same setKey mutation the Keys table
  //    has always used for MULTI_LANGUAGE_ENABLED) ──────────────────────
  const languageEnabled = useQuery(api.configKeys.getMultiLanguageEnabled);
  const [languageConfirm, setLanguageConfirm] = useState<"on" | "off" | null>(null);
  const [languageBusy, setLanguageBusy] = useState(false);
  const [languageError, setLanguageError] = useState<string | null>(null);

  const applyLanguageToggle = async () => {
    if (!languageConfirm) return;
    setLanguageBusy(true);
    setLanguageError(null);
    try {
      await setKey({ key: LANGUAGE_KEY, value: languageConfirm === "on" ? "true" : "false" });
      toast.success(
        languageConfirm === "on"
          ? t("admin:keys.languageOn", { defaultValue: "Multi-language UI enabled platform-wide." })
          : t("admin:keys.languageOff", { defaultValue: "Multi-language UI disabled — the switcher is hidden." }),
      );
      setLanguageConfirm(null);
    } catch (e) {
      setLanguageError(e instanceof Error ? e.message : null);
    } finally {
      setLanguageBusy(false);
    }
  };

  const handleSave = async (key: string) => {
    if (!editValue.trim()) return;
    setSaving(key);
    try {
      await setKey({ key, value: editValue.trim() });
      toast.success(`${key} ${t("admin:keys.saved", { defaultValue: "saved!" })}`);
      setEditingKey(null);
      setEditValue("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("admin:keys.saveFailed", { defaultValue: "Failed to save key." }));
    } finally {
      setSaving(null);
    }
  };

  const handleDelete = async (key: string) => {
    try {
      await deleteKey({ key });
      toast.success(`${key} ${t("admin:keys.removed", { defaultValue: "removed — will use env var if set." })}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("admin:keys.deleteFailed", { defaultValue: "Failed to delete key." }));
    }
  };

  const handleAddCustom = async () => {
    if (!customName.trim() || !customValue.trim()) return;
    setCustomSaving(true);
    try {
      await setKey({ key: `custom:${customName.trim()}`, value: customValue.trim() });
      toast.success(`${t("admin:keys.customKey", { defaultValue: "Custom key" })} "${customName.trim()}" ${t("admin:keys.saved", { defaultValue: "saved!" })}`);
      setCustomName("");
      setCustomValue("");
      setShowAddCustom(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("admin:keys.saveFailed", { defaultValue: "Failed to save key." }));
    } finally {
      setCustomSaving(false);
    }
  };

  if (categories === undefined)
    return <LoadingPanel label={t("admin:keys.loading", { defaultValue: "Loading integrations" })} />;

  // Count configured (excluding env-only keys like Google OAuth)
  const envOnlyKeys = new Set(
    categories
      .flatMap((c) => c.keys)
      .filter((k) => (k as { isEnvOnly?: boolean }).isEnvOnly)
      .map((k) => k.key),
  );
  const regularKeys = categories.flatMap((c) => c.keys.filter((k) => !envOnlyKeys.has(k.key)));
  const configured = regularKeys.filter((k) => k.configured).length;
  const total = regularKeys.length;
  const authCategory = categories.find((c) => c.id === "auth");
  const authConfigured = authCategory ? authCategory.keys.filter((k) => k.configured).length : 0;
  const authTotal = authCategory?.keys.length ?? 0;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* ── Language master toggle ──────────────────────────────────── */}
      <div className={cn("cmdos-panel p-5", languageEnabled ? "cmdos-panel--accent" : "")}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Languages className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold tracking-tight text-foreground">
                {t("admin:keys.languageTitle", { defaultValue: "Language master toggle" })}
              </h2>
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted-foreground">
                {t("admin:keys.languageDesc", {
                  defaultValue:
                    "Controls the MULTI_LANGUAGE_ENABLED config key. When off, the language switcher is hidden platform-wide and every surface stays in English. When on, students can switch between English, Amharic, Afaan Oromoo and Tigrigna.",
                })}
              </p>
              <p className="mt-1.5 font-mono text-[10px] text-muted-foreground/70">
                {LANGUAGE_KEY} = &quot;{languageEnabled ? "true" : "false"}&quot; · {t("admin:keys.languageVia", { defaultValue: "same configKeys.setKey path as the table below" })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider",
                languageEnabled
                  ? "border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-300"
                  : "border-white/10 bg-white/[0.04] text-muted-foreground",
              )}
            >
              {languageEnabled
                ? t("admin:keys.languageStateOn", { defaultValue: "enabled" })
                : t("admin:keys.languageStateOff", { defaultValue: "disabled" })}
            </span>
            <Switch
              checked={languageEnabled === true}
              disabled={languageEnabled === undefined || languageBusy}
              onCheckedChange={(next) => setLanguageConfirm(next ? "on" : "off")}
              aria-label={t("admin:keys.languageToggleLabel", { defaultValue: "Enable multi-language UI" })}
            />
          </div>
        </div>
        {languageError && (
          <p className="mt-3 rounded-lg bg-rose-400/10 px-3 py-2 font-mono text-[11px] text-rose-300">
            {languageError}
          </p>
        )}
      </div>

      {/* ── Legacy status banner ──────────────────────────────────────── */}
      <div className="cmdos-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
              <KeyRound className="size-4 text-primary" />
              {t("admin:keys.title", { defaultValue: "API Keys & Integrations" })}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t("admin:keys.subtitle", {
                defaultValue:
                  "All keys are stored in the database and picked up by the backend automatically. No Convex dashboard access needed (except Google OAuth — see below).",
              })}
            </p>
          </div>
          <span className="glass-chip flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px]">
            <span className={cn("size-2 rounded-full", configured === total ? "bg-emerald-400" : "bg-amber-400")} /> {configured}/{total} {t("admin:keys.configured", { defaultValue: "configured" })}
          </span>
        </div>
      </div>

      {/* ── Google OAuth — honest notice (unchanged copy semantics) ──── */}
      {authCategory && (
        <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-5">
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
              <ShieldCheck className="size-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold text-foreground">
                {t("admin:keys.oauthTitle", { defaultValue: "Google OAuth — requires one manual Convex step" })}
              </h3>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                {t("admin:keys.oauthBody", {
                  defaultValue:
                    "Google OAuth credentials cannot be database-backed because Convex's auth provider reads them at deploy/cold-start time — before any database query is possible. This is an architectural constraint of @convex-dev/auth, not something we can work around.",
                })}
              </p>
              <div className="mt-3 flex flex-col gap-2">
                {authCategory.keys.map((k) => (
                  <div key={k.key} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2.5">
                    <Badge className={cn("font-mono text-[9px]", k.configured ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300")}>
                      {k.configured ? "configured · env" : "not set · env"}
                    </Badge>
                    <span className="text-sm font-semibold text-foreground">{k.label}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">{k.key}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 rounded-xl border border-white/5 bg-black/20 p-4">
                <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  {t("admin:keys.oauthHowTitle", { defaultValue: "How to set Google OAuth (one-time setup):" })}
                </p>
                <ol className="list-inside list-decimal space-y-1.5 text-[12px] leading-relaxed text-muted-foreground">
                  <li>{t("admin:keys.oauthStep1", { defaultValue: "Go to convex.dev/dashboard → select your project → Settings → Environment Variables" })}</li>
                  <li>{t("admin:keys.oauthStep2", { defaultValue: "Add GOOGLE_CLIENT_ID with your OAuth client ID from Google Cloud Console" })}</li>
                  <li>{t("admin:keys.oauthStep3", { defaultValue: "Add GOOGLE_CLIENT_SECRET with your OAuth client secret" })}</li>
                  <li>{t("admin:keys.oauthStep4", { defaultValue: "Redeploy: run npx convex dev locally, or push to trigger a production deploy" })}</li>
                </ol>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  {t("admin:keys.oauthStatus", { defaultValue: "Status:" })}{" "}
                  {authConfigured === authTotal ? (
                    <span className="font-semibold text-emerald-300">{t("admin:keys.oauthOk", { defaultValue: "Both keys detected — Google sign-in should work" })}</span>
                  ) : (
                    <span className="text-amber-300">{t("admin:keys.oauthMissing", { defaultValue: "Keys not yet set in Convex env vars" })}</span>
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Backend outdated warning ──────────────────────────────────── */}
      {backendOutdated === true && configured > 0 && (
        <div className="rounded-2xl border border-rose-400/30 bg-rose-400/[0.08] p-5">
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-rose-400/15">
              <AlertTriangle className="size-5 text-rose-400" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold text-rose-300">
                {t("admin:keys.outdatedTitle", { defaultValue: "Backend needs updating — your keys won't work yet" })}
              </h3>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                {t("admin:keys.outdatedBody", {
                  defaultValue:
                    "Keys are saved in the database, but the Convex backend is running older code that doesn't read from the database yet.",
                })}
              </p>
              <div className="mt-3 rounded-xl border border-white/5 bg-black/20 p-4 font-mono text-[12px] leading-loose">
                <p className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  {t("admin:keys.runLocal", { defaultValue: "Run on your computer:" })}
                </p>
                <code className="block text-emerald-300">cd nexus-academy</code>
                <code className="block text-emerald-300">git pull</code>
                <code className="block text-emerald-300">npx convex dev</code>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── All configured success ────────────────────────────────────── */}
      {configured === total && total > 0 && backendOutdated !== true && (
        <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15">
              <CheckCircle2 className="size-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-sm font-bold text-emerald-300">
                {t("admin:keys.allConfigured", { defaultValue: "All integrations configured!" })}
              </p>
              <p className="text-[12px] text-muted-foreground">
                {t("admin:keys.allConfiguredBody", { defaultValue: "AI, payments, video, Telegram, and GitHub are all database-backed and ready." })}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Key categories (skip auth — handled above) ────────────────── */}
      {categories
        .filter((cat) => cat.id !== "auth")
        .map((cat) => (
          <div key={cat.id} className="cmdos-panel p-5">
            <p className="cmdos-eyebrow mb-4">
              {cat.label} · {cat.keys.filter((k) => k.configured).length}/{cat.keys.length}
            </p>
            <div className="flex flex-col gap-2">
              {cat.keys.map((k) => {
                const isEnvOnly = (k as { isEnvOnly?: boolean }).isEnvOnly === true;
                return (
                  <div key={k.key} className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">{k.label}</span>
                          <Badge className={cn("font-mono text-[9px]", k.configured ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300")}>
                            {k.configured ? t("admin:keys.configured", { defaultValue: "configured" }) : t("admin:keys.notSet", { defaultValue: "not set" })}
                          </Badge>
                          <Badge variant="outline" className="font-mono text-[9px] text-muted-foreground">
                            {k.source}
                          </Badge>
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{k.key} · {k.description}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {editingKey === k.key ? (
                          <>
                            <Input
                              type="password"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              placeholder={t("admin:keys.pasteValue", { defaultValue: "Paste the key value here..." })}
                              className="h-8 w-64 rounded-lg bg-white/[0.04] font-mono text-xs"
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void handleSave(k.key);
                                if (e.key === "Escape") {
                                  setEditingKey(null);
                                  setEditValue("");
                                }
                              }}
                            />
                            <Button size="sm" className="h-8 cursor-pointer rounded-lg" onClick={() => void handleSave(k.key)} disabled={saving === k.key || !editValue.trim()}>
                              {saving === k.key ? <Loader2 className="size-3 animate-spin" /> : <CheckCircle2 className="size-3" />} {t("admin:common.save", { defaultValue: "Save" })}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 cursor-pointer rounded-lg text-muted-foreground"
                              onClick={() => {
                                setEditingKey(null);
                                setEditValue("");
                              }}
                            >
                              {t("admin:common.cancel", { defaultValue: "Cancel" })}
                            </Button>
                          </>
                        ) : isEnvOnly ? (
                          <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] px-2.5 font-mono text-[10px] text-amber-300">
                            <Lock className="size-3" /> {t("admin:keys.envOnly", { defaultValue: "env only" })}
                          </span>
                        ) : (
                          <>
                            {k.helpUrl && !k.configured && (
                              <a
                                href={k.helpUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 font-mono text-[10px] text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
                              >
                                {t("admin:keys.getKey", { defaultValue: "Get Key" })} <ExternalLink className="size-3" />
                              </a>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 cursor-pointer rounded-lg bg-white/[0.04] font-mono text-[10px]"
                              onClick={() => {
                                setEditingKey(k.key);
                                setEditValue("");
                              }}
                            >
                              {k.configured ? t("admin:keys.update", { defaultValue: "Update" }) : t("admin:keys.addKey", { defaultValue: "Add key" })}
                            </Button>
                            {k.configured && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 cursor-pointer rounded-lg text-muted-foreground hover:text-rose-300"
                                onClick={() => void handleDelete(k.key)}
                                aria-label={`${t("admin:keys.deleteKeyLabel", { defaultValue: "Delete key" })} ${k.key}`}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

      {/* ── Custom keys ───────────────────────────────────────────────── */}
      <div className="cmdos-panel p-5">
        <div className="mb-4 flex items-center justify-between">
          <p className="cmdos-eyebrow">
            {t("admin:keys.customKeys", { defaultValue: "Custom Keys" })}
            {customKeys && customKeys.length > 0 ? ` · ${customKeys.length}` : ""}
          </p>
          {!showAddCustom && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 cursor-pointer rounded-lg bg-white/[0.04] font-mono text-[10px]"
              onClick={() => setShowAddCustom(true)}
            >
              <Plus className="mr-1 size-3" /> {t("admin:keys.addCustom", { defaultValue: "Add custom key" })}
            </Button>
          )}
        </div>

        {showAddCustom && (
          <div className="mb-3 flex flex-wrap items-end gap-2 rounded-xl border border-primary/20 bg-primary/[0.04] p-3">
            <div className="min-w-0 flex-1">
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                {t("admin:keys.name", { defaultValue: "Name" })}
              </label>
              <Input
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. MY_API_KEY"
                className="h-8 rounded-lg bg-white/[0.04] font-mono text-xs"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setShowAddCustom(false);
                    setCustomName("");
                    setCustomValue("");
                  }
                }}
              />
            </div>
            <div className="min-w-[200px] flex-1">
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                {t("admin:keys.value", { defaultValue: "Value" })}
              </label>
              <Input
                type="password"
                value={customValue}
                onChange={(e) => setCustomValue(e.target.value)}
                placeholder={t("admin:keys.pasteSecret", { defaultValue: "Paste the secret value..." })}
                className="h-8 rounded-lg bg-white/[0.04] font-mono text-xs"
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleAddCustom();
                  if (e.key === "Escape") {
                    setShowAddCustom(false);
                    setCustomName("");
                    setCustomValue("");
                  }
                }}
              />
            </div>
            <Button size="sm" className="h-8 cursor-pointer rounded-lg" onClick={() => void handleAddCustom()} disabled={customSaving || !customName.trim() || !customValue.trim()}>
              {customSaving ? <Loader2 className="size-3 animate-spin" /> : <CheckCircle2 className="size-3" />} {t("admin:common.save", { defaultValue: "Save" })}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 cursor-pointer rounded-lg text-muted-foreground"
              onClick={() => {
                setShowAddCustom(false);
                setCustomName("");
                setCustomValue("");
              }}
            >
              {t("admin:common.cancel", { defaultValue: "Cancel" })}
            </Button>
          </div>
        )}

        {customKeys && customKeys.length > 0 && (
          <div className="flex flex-col gap-2">
            {customKeys.map((k) => (
              <div key={k.key} className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">{k.label}</span>
                      <Badge className="bg-emerald-400/10 font-mono text-[9px] text-emerald-300">{t("admin:keys.configured", { defaultValue: "configured" })}</Badge>
                      <Badge variant="outline" className="font-mono text-[9px] text-muted-foreground">database</Badge>
                    </div>
                    <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{k.key}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 cursor-pointer rounded-lg bg-white/[0.04] font-mono text-[10px]"
                      onClick={() => {
                        setEditingKey(k.key);
                        setEditValue("");
                      }}
                    >
                      {t("admin:keys.update", { defaultValue: "Update" })}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 cursor-pointer rounded-lg text-muted-foreground hover:text-rose-300"
                      onClick={() => void handleDelete(k.key)}
                      aria-label={`${t("admin:keys.deleteKeyLabel", { defaultValue: "Delete key" })} ${k.key}`}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {(!customKeys || customKeys.length === 0) && !showAddCustom && (
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            {t("admin:keys.noCustom", {
              defaultValue:
                "No custom keys yet. Use \"Add custom key\" for any integration that doesn't have a dedicated field above. Custom keys are resolved with resolveConfigValue just like the built-in ones.",
            })}
          </p>
        )}
      </div>

      {/* Language toggle confirmation — the switch only applies after the
          admin explicitly confirms the platform-wide effect. */}
      <AdminConfirmDialog
        open={languageConfirm !== null}
        onOpenChange={(open) => {
          if (!open) setLanguageConfirm(null);
        }}
        tone={languageConfirm === "on" ? "warn" : "warn"}
        icon={Languages}
        title={
          languageConfirm === "on"
            ? t("admin:keys.confirmOnTitle", { defaultValue: "Enable multi-language UI?" })
            : t("admin:keys.confirmOffTitle", { defaultValue: "Disable multi-language UI?" })
        }
        description={
          languageConfirm === "on"
            ? t("admin:keys.confirmOnBody", {
                defaultValue:
                  "The language switcher appears across the landing page and dashboard for every student, and surfaces begin rendering translated strings. You can turn it off again at any time.",
              })
            : t("admin:keys.confirmOffBody", {
                defaultValue:
                  "The language switcher disappears for every student and all surfaces force English. Saved student language choices are kept but not applied while the master toggle is off.",
              })
        }
        detail={<span>setKey(&quot;{LANGUAGE_KEY}&quot;, &quot;{languageConfirm === "on" ? "true" : "false"}&quot;)</span>}
        confirmLabel={languageConfirm === "on"
          ? t("admin:keys.confirmOn", { defaultValue: "Enable" })
          : t("admin:keys.confirmOff", { defaultValue: "Disable" })}
        busy={languageBusy}
        onConfirm={() => void applyLanguageToggle()}
      />
    </div>
  );
}
