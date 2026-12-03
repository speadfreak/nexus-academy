// Admin Command OS — Growth · Telegram broadcast (Wave 6 rebuild).
//
// Extracted from the legacy Admin.tsx broadcast tab with the SAME contract:
//   · api.telegram.listTelegramChannels   (skip-gated on adminAccess)
//   · api.telegram.getBroadcastTemplates  (skip-gated on adminAccess)
//   · api.telegram.getBroadcastLog        (skip-gated on adminAccess)
//   · api.telegram.addTelegramChannel / removeTelegramChannel / setAutoPost
//   · api.telegramActions.sendBroadcast   (action)
// Destructive action (remove channel) upgraded from an unconfirmed click to
// the styled AdminConfirmDialog — user confirmation still required, honest
// copy about what is lost.
// Integrations status (for the TELEGRAM_BOT_TOKEN warning) is passed down —
// the console keeps the single shared subscription.

import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { useAction, useMutation, useQuery } from "convex/react";
import { AlertTriangle, Loader2, Plus, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { relativeTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { SectionHeader, LoadingPanel } from "@/components/admin/cmdos/kit";
import { AdminConfirmDialog } from "../AdminConfirmDialog";

type Channel = FunctionReturnType<typeof api.telegram.listTelegramChannels>[number];
type Template = FunctionReturnType<typeof api.telegram.getBroadcastTemplates>[number];
type BroadcastLogEntry = FunctionReturnType<typeof api.telegram.getBroadcastLog>[number];

type IntegrationStatus = NonNullable<
  FunctionReturnType<typeof api.adminCenter.getIntegrationStatus>
>[number];

export interface BroadcastSectionProps {
  adminAccess: boolean;
  integrations: IntegrationStatus[] | undefined;
}

export function BroadcastSection({ adminAccess, integrations }: BroadcastSectionProps) {
  const { t } = useTranslation();

  // Legacy contract — same queries, same skip gating (the section mounts
  // only when the broadcast tab is active).
  const channels = useQuery(
    api.telegram.listTelegramChannels,
    adminAccess ? undefined : "skip",
  );
  const templates = useQuery(
    api.telegram.getBroadcastTemplates,
    adminAccess ? undefined : "skip",
  );
  const broadcastLog = useQuery(
    api.telegram.getBroadcastLog,
    adminAccess ? undefined : "skip",
  );
  const addChannel = useMutation(api.telegram.addTelegramChannel);
  const removeChannel = useMutation(api.telegram.removeTelegramChannel);
  const setAutoPost = useMutation(api.telegram.setAutoPost);
  const sendBroadcastAction = useAction(api.telegramActions.sendBroadcast);

  const [channelName, setChannelName] = useState("");
  const [channelChatId, setChannelChatId] = useState("");
  const [selectedChannels, setSelectedChannels] = useState<string[]>([]);
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcasting, setBroadcasting] = useState(false);
  const [addingChannel, setAddingChannel] = useState(false);
  const [autoPostActing, setAutoPostActing] = useState<string | null>(null);
  const [removingChannel, setRemovingChannel] = useState<Channel | null>(null);
  const [removingBusy, setRemovingBusy] = useState(false);

  const handleAddChannel = async () => {
    if (addingChannel) return;
    if (!channelName.trim() || !channelChatId.trim()) {
      toast.error(t("admin:broadcast.addRequiresBoth", { defaultValue: "Channel name and chat id are required." }));
      return;
    }
    setAddingChannel(true);
    try {
      await addChannel({
        name: channelName.trim(),
        chatId: channelChatId.trim(),
      });
      toast.success(
        t("admin:broadcast.added", {
          defaultValue: "Channel added. Auto-post starts OFF — toggle it if you want it.",
        }),
      );
      setChannelName("");
      setChannelChatId("");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("admin:broadcast.addFailed", { defaultValue: "Could not add the channel." }),
      );
    } finally {
      setAddingChannel(false);
    }
  };

  const handleRemoveChannel = async (channelId: string) => {
    setRemovingBusy(true);
    try {
      await removeChannel({ channelId: channelId as never });
      setSelectedChannels((p) => p.filter((id) => id !== channelId));
      toast.success(t("admin:broadcast.removed", { defaultValue: "Channel removed." }));
      setRemovingChannel(null);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("admin:broadcast.removeFailed", { defaultValue: "Could not remove the channel." }),
      );
    } finally {
      setRemovingBusy(false);
    }
  };

  const handleToggleAutoPost = async (channelId: string, enabled: boolean) => {
    setAutoPostActing(channelId);
    try {
      await setAutoPost({ channelId: channelId as never, enabled });
      toast.success(
        enabled
          ? t("admin:broadcast.autoPostOn", { defaultValue: "Auto-post enabled for this channel." })
          : t("admin:broadcast.autoPostOff", { defaultValue: "Auto-post disabled." }),
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("admin:broadcast.autoPostFailed", { defaultValue: "Could not update auto-post." }),
      );
    } finally {
      setAutoPostActing(null);
    }
  };

  const handleBroadcast = async () => {
    if (broadcasting) return;
    if (selectedChannels.length === 0) {
      toast.error(t("admin:broadcast.pickChannel", { defaultValue: "Pick at least one channel to broadcast to." }));
      return;
    }
    if (!broadcastMessage.trim()) {
      toast.error(t("admin:broadcast.writeMessage", { defaultValue: "Write a message first." }));
      return;
    }
    setBroadcasting(true);
    try {
      const r = await sendBroadcastAction({
        channelIds: selectedChannels as never[],
        message: broadcastMessage.trim(),
      });
      toast.success(
        `${t("admin:broadcast.sentPrefix", { defaultValue: "Broadcast sent —" })} ${r.sent} ${t("admin:broadcast.delivered", { defaultValue: "delivered" })}${r.failed > 0 ? `, ${r.failed} ${t("admin:broadcast.failedCount", { defaultValue: "failed" })}` : ""}.`,
      );
      setBroadcastMessage("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("admin:broadcast.failed", { defaultValue: "Broadcast failed." }),
      );
    } finally {
      setBroadcasting(false);
    }
  };

  const telegramConfigured =
    integrations?.find((i) => i.id === "telegram")?.configured !== false;

  if (channels === undefined && templates === undefined && broadcastLog === undefined) {
    return <LoadingPanel label={t("admin:broadcast.loading", { defaultValue: "Loading broadcast" })} />;
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Channels */}
      <div className="cmdos-panel p-5">
        <SectionHeader
          eyebrow={t("admin:broadcast.eyebrow", { defaultValue: "growth · telegram" })}
          title={t("admin:broadcast.title", { defaultValue: "Telegram broadcast" })}
          description={t("admin:broadcast.description", {
            defaultValue:
              "Send a message to one or more channels. Auto-post on new content is OFF per channel.",
          })}
        />
        {!telegramConfigured && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-400/25 bg-amber-400/10 p-4">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" />
            <div>
              <p className="text-sm font-bold text-amber-300">TELEGRAM_BOT_TOKEN not set</p>
              <p className="mt-1 text-[13px] text-amber-200/80">
                {t("admin:broadcast.tokenMissing", {
                  defaultValue: "Create a bot with @BotFather and paste its token in the Keys tab.",
                })}
              </p>
            </div>
          </div>
        )}
        <p className="cmdos-eyebrow mt-5">channels</p>
        <div className="mt-3 flex flex-col gap-2">
          {channels === undefined ? (
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
          ) : channels.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-white/[0.02] px-4 py-6 text-center text-sm text-muted-foreground">
              {t("admin:broadcast.noChannels", { defaultValue: "No channels yet — add the first one below." })}
            </p>
          ) : (
            channels.map((ch) => (
              <div key={ch._id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3.5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{ch.name}</p>
                  <p className="truncate font-mono text-[10px] text-muted-foreground">chat id: {ch.chatId}</p>
                </div>
                <label className="flex cursor-pointer items-center gap-2 font-mono text-[10px] text-muted-foreground">
                  <Switch
                    checked={ch.autoPost}
                    disabled={autoPostActing === ch._id}
                    onCheckedChange={(next) => void handleToggleAutoPost(ch._id, next)}
                  />
                  auto-post
                </label>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 cursor-pointer text-muted-foreground hover:text-rose-300"
                  onClick={() => setRemovingChannel(ch)}
                  aria-label={`${t("admin:broadcast.removeChannel", { defaultValue: "Remove channel" })} ${ch.name}`}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ))
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Input
            value={channelName}
            onChange={(e) => setChannelName(e.target.value)}
            placeholder={t("admin:broadcast.channelName", { defaultValue: "Channel name" })}
            className="h-9 w-56 rounded-xl bg-white/[0.04] font-mono text-xs"
          />
          <Input
            value={channelChatId}
            onChange={(e) => setChannelChatId(e.target.value)}
            placeholder={t("admin:broadcast.chatId", { defaultValue: "chat id (e.g. -1001234567890)" })}
            className="h-9 w-56 rounded-xl bg-white/[0.04] font-mono text-xs"
          />
          <Button size="sm" className="h-9 cursor-pointer rounded-xl" onClick={() => void handleAddChannel()} disabled={addingChannel}>
            {addingChannel ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
            {t("admin:broadcast.addChannel", { defaultValue: "Add channel" })}
          </Button>
        </div>
        <p className="mt-2 font-mono text-[10px] leading-relaxed text-muted-foreground">
          {t("admin:broadcast.chatIdHow", {
            defaultValue:
              "How to get a chat id: add your bot to the group/channel, then send any message and open https://api.telegram.org/bot<TOKEN>/getUpdates — the numeric id appears in the result.",
          })}
        </p>
      </div>

      {/* Compose */}
      <div className="cmdos-panel p-5">
        <p className="cmdos-eyebrow">{t("admin:broadcast.compose", { defaultValue: "compose broadcast" })}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(templates ?? []).map((tpl: Template) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => setBroadcastMessage(tpl.text)}
              className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 font-mono text-[10px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
            >
              {tpl.id}
            </button>
          ))}
        </div>
        <Textarea
          value={broadcastMessage}
          onChange={(e) => setBroadcastMessage(e.target.value)}
          placeholder={t("admin:broadcast.messagePlaceholder", { defaultValue: "Write the message… (HTML is supported)" })}
          className="mt-3 min-h-24 rounded-xl bg-white/[0.04] font-mono text-xs"
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {(channels ?? []).map((ch) => (
            <label
              key={ch._id}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 font-mono text-[11px] transition-colors",
                selectedChannels.includes(ch._id)
                  ? "border-primary/50 bg-primary/10 text-primary"
                  : "border-white/10 bg-white/[0.04] text-muted-foreground hover:border-white/25",
              )}
            >
              <input
                type="checkbox"
                className="accent-[var(--primary)]"
                checked={selectedChannels.includes(ch._id)}
                onChange={(e) =>
                  setSelectedChannels((p) =>
                    e.target.checked ? [...p, ch._id] : p.filter((id) => id !== ch._id),
                  )
                }
              />
              {ch.name}
            </label>
          ))}
        </div>
        <Button onClick={() => void handleBroadcast()} disabled={broadcasting} className="mt-4 h-10 cursor-pointer rounded-xl">
          {broadcasting ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          {t("admin:broadcast.send", { defaultValue: "Send broadcast" })}
        </Button>
      </div>

      {/* History */}
      <div className="cmdos-panel p-5">
        <p className="cmdos-eyebrow">{t("admin:broadcast.history", { defaultValue: "broadcast history" })}</p>
        <div className="mt-3 flex flex-col gap-2">
          {(broadcastLog ?? []).length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t("admin:broadcast.nothingYet", { defaultValue: "Nothing broadcast yet." })}
            </p>
          ) : (
            (broadcastLog ?? []).map((e: BroadcastLogEntry) => (
              <div key={e._id} className="rounded-xl border border-white/5 bg-white/[0.02] px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <p className="truncate text-sm text-foreground">{e.message}</p>
                  <Badge className={cn("shrink-0 font-mono text-[9px]", e.status === "sent" ? "bg-emerald-400/10 text-emerald-300" : "bg-rose-400/10 text-rose-300")}>
                    {e.status}
                  </Badge>
                </div>
                <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                  {e.channels.join(", ")} · {relativeTime(e.sentAt)}
                </p>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Destructive confirm — remove channel */}
      <AdminConfirmDialog
        open={removingChannel !== null}
        onOpenChange={(open) => {
          if (!open && !removingBusy) setRemovingChannel(null);
        }}
        tone="danger"
        title={t("admin:broadcast.removeTitle", { defaultValue: "Remove this channel?" })}
        description={t("admin:broadcast.removeBody", {
          defaultValue:
            "The channel is detached from broadcasts immediately. Past broadcast history is kept, but this channel will not receive future announcements until it is added again.",
        })}
        detail={removingChannel ? <span>channel: {removingChannel.name} · chat id: {removingChannel.chatId}</span> : null}
        confirmLabel={t("admin:broadcast.removeConfirm", { defaultValue: "Remove channel" })}
        busy={removingBusy}
        onConfirm={() => removingChannel && void handleRemoveChannel(removingChannel._id)}
      />
    </div>
  );
}
