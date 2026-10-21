export function installFakeVoiceMedia(navigator: Navigator) {
  const sent: { type: string; item?: { call_id?: string; output?: string }; [key: string]: unknown }[] = [];
  const track = {
    kind: "audio", enabled: true, muted: false, readyState: "live", onmute: null as (() => void) | null,
    onunmute: null as (() => void) | null, onended: null as (() => void) | null,
    stop() { this.readyState = "ended"; },
  };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  const channel = {
    readyState: "open", onopen: null as (() => void) | null,
    onmessage: null as ((message: { data: string }) => void) | null,
    send: (message: string) => sent.push(JSON.parse(message)),
    close() { this.readyState = "closed"; },
  };
  let acquisitions = 0;
  let peer: FakePeer | null = null;
  class FakePeer {
    iceGatheringState = "complete";
    localDescription: { sdp: string } | null = null;
    closed = false;
    constructor() { peer = this; }
    addTrack() {}
    getSenders() { return [{ track, replaceTrack: async () => {} }]; }
    createDataChannel() { return channel; }
    async createOffer() { return { type: "offer", sdp: "simulated-offer" }; }
    async setLocalDescription(description: { sdp: string }) { this.localDescription = description; }
    async setRemoteDescription() {}
    close() { this.closed = true; }
  }
  const originals = ["RTCPeerConnection", "Audio"].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  Object.defineProperty(globalThis, "RTCPeerConnection", { value: FakePeer, configurable: true });
  Object.defineProperty(globalThis, "Audio", { value: function () { return document.createElement("audio"); }, configurable: true });
  const originalMedia = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      enumerateDevices: async () => [{ deviceId: "simulated-mic", kind: "audioinput", label: "Simulated mic" }],
      getUserMedia: async () => { acquisitions++; return stream; },
    },
  });
  return {
    track, channel, sent,
    get acquisitions() { return acquisitions; },
    get peer() { return peer; },
    event(value: Record<string, unknown>) { channel.onmessage?.({ data: JSON.stringify(value) }); },
    restore() {
      for (const [name, descriptor] of originals) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else Reflect.deleteProperty(globalThis, name);
      }
      if (originalMedia) Object.defineProperty(navigator, "mediaDevices", originalMedia);
      else Reflect.deleteProperty(navigator, "mediaDevices");
    },
  };
}
