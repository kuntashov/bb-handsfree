import React, { useSyncExternalStore } from "react";
import { voiceAgent } from "../voice/agent";
import { MicIcon, StopIcon, WaveformIcon } from "./voice-chrome";

export function useVoiceStatus() {
  const state = useSyncExternalStore(voiceAgent.subscribe, voiceAgent.getState);
  const micSuspended = useSyncExternalStore(voiceAgent.subscribe, voiceAgent.getMicSuspended);
  const muted = state === "muted";
  const connecting = state === "connecting";
  const active = state === "live" || muted;
  const label = connecting ? "Connecting…" : micSuspended ? "Mic paused" : muted ? "Muted" : active ? "Connected" : "Voice off";
  return { state, muted, connecting, active, micSuspended, label };
}

export function VoiceControls() {
  const { state, muted, connecting, active, label } = useVoiceStatus();
  const buttonClass = "inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-border bg-background px-3 text-sm text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

  return (
    <div role="group" aria-label="Handsfree voice controls" className="space-y-3 p-3 text-foreground">
      <p role="status" className="text-sm">{label}</p>
      <div className="flex flex-wrap gap-2">
        {state === "idle" ? (
          <button type="button" aria-label="Start Aide voice agent" className={buttonClass} onClick={() => voiceAgent.toggleFromSurface()}>
            <WaveformIcon live={false} />Start
          </button>
        ) : (
          <>
            {active ? (
              <button type="button" aria-label={muted ? "Unmute Aide microphone" : "Mute Aide microphone"} aria-pressed={muted} className={buttonClass} onClick={() => voiceAgent.toggleMuteFromSurface()}>
                <MicIcon slashed={muted} />{muted ? "Unmute" : "Mute"}
              </button>
            ) : null}
            <button type="button" aria-label={connecting ? "Cancel Aide voice connection" : "Stop Aide voice session"} className={buttonClass} onClick={() => voiceAgent.stopFromSurface()}>
              <StopIcon />{connecting ? "Cancel" : "Stop"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
