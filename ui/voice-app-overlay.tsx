import React, { useEffect } from "react";
import { useBbContext, useBbNavigate, useRealtime, useRpc } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "../server";
import { voiceAgent } from "../voice/agent";
import { clientDescriptor } from "../shared/client-identity";
import { VoiceOrb } from "./voice-orb";
import { useShortcutSync } from "../shared/shortcut-store";

export function VoiceAppOverlay() {
  const rpc = useRpc<typeof rpcContract>();
  const { threadId, projectId } = useBbContext();
  const navigate = useBbNavigate();

  useEffect(() => voiceAgent.bindFallback({
    rpc,
    context: { threadId: threadId ?? null, projectId: projectId ?? null, onNewThreadScreen: false },
    openNewThread: (targetProjectId) => navigate.toCompose({
      ...(targetProjectId ? { projectId: targetProjectId } : {}),
      focusPrompt: true,
    }),
  }), [rpc, threadId, projectId, navigate]);

  useShortcutSync();
  useRealtime("voice-call", (payload) => {
    const nonce = (payload as { nonce?: unknown } | null)?.nonce;
    if (typeof nonce === "string") voiceAgent.onCallStarted(nonce);
  });
  useRealtime("voice-mute", (payload) => {
    const muted = (payload as { muted?: unknown } | null)?.muted;
    if (typeof muted === "boolean") voiceAgent.setMuted(muted);
  });
  useRealtime("voice-presence", (payload) => voiceAgent.ingestPresence(payload));
  useRealtime("voice-command", (payload) => voiceAgent.applyVoiceCommand(payload));
  useRealtime("voice-presence-query", () => voiceAgent.answerPresenceQuery());
  useRealtime("aide-thread-event", (payload) => {
    const event = payload as { kind?: unknown; threadId?: unknown; title?: unknown; detail?: unknown } | null;
    if (typeof event?.kind === "string" && typeof event.threadId === "string" && typeof event.title === "string") {
      voiceAgent.enqueueThreadEvent({
        kind: event.kind,
        threadId: event.threadId,
        title: event.title,
        detail: typeof event.detail === "string" ? event.detail : null,
      });
    }
  });
  useEffect(() => voiceAgent.requestPresence(), []);

  return clientDescriptor.mobile ? null : <VoiceOrb />;
}
