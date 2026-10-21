# Handsfree voice — architecture & terminology

Aide is a voice operator for bb: you talk, it drives bb (focuses threads, starts
work, reads output, edits the composer). The call is WebRTC to the OpenAI
Realtime API — microphone capture and audio playback happen in the bb app (a
webview); the plugin backend holds the API key, does the SDP exchange, and runs
tools via the bb SDK.

This is the shared vocabulary and how it actually works. For behaviors, see
[scenarios](./handsfree-voice-scenarios.md).

## Terminology

- **Realm** — an isolated JavaScript world (own globals and memory), like a
  browser tab. Two realms share nothing directly.
- **Surface** — a place the plugin renders: the desktop orb, composer button, sidebar
  footer disclosure, and Handsfree page. Surfaces from one loaded plugin module
  share its singleton; a surface is not itself a separate realm.
- **Client** — one connected bb app instance: the desktop app, or a phone
  viewing over bb-connect. One client hosts several surfaces/realms.
- **WebRTC call** — the live audio connection between one client's microphone and
  OpenAI. Held by the realm that created it.
- **Owner** — the realm that physically holds the call: its `RTCPeerConnection`,
  mic capture, and audio element.
- **Mirror** — a realm that only reflects a call it doesn't own and relays
  controls to the owner.
- **Presence** — coarse call state (connecting / live / muted / idle + duration)
  broadcast so every surface can mirror it.
- **Command** — a control intent (stop / mute / unmute) relayed to the owner,
  addressed by nonce.
- **Nonce** — a per-call id; also the session id the transcript is logged under.
  Addresses presence and commands to one specific call.
- **clientId / realmId** — ids we mint for observability. `clientId` persists in
  localStorage (stable per device/browser); `realmId` is fresh per realm load
  (identifies one loaded module instance).

## One call, one realm

A WebRTC call is three physical things — a network connection, the microphone, an
audio element — held by JS objects in a single realm. They can't move to another
realm. Controls sharing that module act directly on its singleton. Controls in
other realms mirror its state and relay commands to the owner.

Separate windows or native webviews may load separate module instances. A single
realm can contain composer, page, and orb or footer controls without creating another
call owner.

## Cross-surface state

The only channel across realms is bb's realtime bus. The plugin **backend** can
`bb.realtime.publish(channel, payload)` to every connected client; a surface can
only **subscribe** (`useRealtime`). There is no client-to-client publish, so a
surface "broadcasts" by calling an RPC that publishes.

- The owner publishes **presence** on each coarse transition and on a ~10s
  heartbeat.
- Every other realm mirrors it. A mirror older than ~25s (two missed heartbeats)
  is treated as gone — so a vanished owner never leaves a ghost "live".
- Controls from a non-owner relay as **commands** addressed by nonce; only the
  realm holding that nonce acts.
- Result: composer pill, sidebar, and page all reflect and control the one live
  call, whichever surface started it.

Coarse only: who's-speaking isn't broadcast (too chatty); it shows on surfaces sharing the owner instance.

## Persistent runtime and temporary controls

The all-client `experimental_appOverlay` mounts outside route contents. It owns
route fallback bindings, shortcut synchronization, and the six global channels:
`voice-call`, `voice-mute`, `voice-presence`, `voice-command`,
`voice-presence-query`, and `aide-thread-event`. Binding is installed before the
initial presence query. Composer and page controls read the same store; the page
alone retains `aide-log` for history refresh.

Composer `bind()` sources outrank fallback sources. The overlay supplies RPC,
current route context, and `useBbNavigate().toCompose()` without claiming a draft.
The page can keep a fallback; the last composer unmount leaves fallback tools
available. Draft edits still require a matching composer, and visible mobile
workspace context retains its existing precedence.

Mobile registers `experimental_sidebarFooter` with `kind: "disclosure"`. The host
unmounts closed content, so that content only reads state and invokes surface
controls. Closing it, hiding the sidebar, or changing routes does not stop a
call. Plugin-generation disposal and `pagehide` still release owned resources.
No thread-list replacement is registered. BB 0.46.1 / SDK 0.6.49 is the minimum
verified baseline for these surfaces; older runtimes are not claimed.

Desktop renders `VoiceOrb` inside that same overlay; mobile renders no orb,
including on iPad. Narrow desktop windows retain the orb. `VoiceControls` and
`useVoiceStatus` provide the shared disclosure actions and coarse state. Opening
or closing either disclosure does not start, stop, or transfer a call.

The orb uses only coarse call state for decorative motion: idle is static,
connecting has a dashed boundary, and live/muted shimmer continuously unless
reduced motion is requested. Muted and mic-paused states have explicit labels and
a slashed microphone icon. There is no audio analyser or additional capture path.

`voice-orb-position.ts` validates browser-local versioned normalized coordinates
and computes bounded orb/control geometry. A primary-pointer movement beyond
6 px becomes a captured drag; successful release saves the position. Cancel or
lost capture restores the original position without a write. Resize recomputes
from normalized coordinates. The 56 px orb starts bottom-right with a preferred
16 px margin; small viewports reduce the margin/size and scroll bounded controls.
Only the orb and panel intercept input. Escape closes controls and returns focus;
all actions work without dragging.

## Client, device, and realtime scope

`bb.realtime.publish` reaches "every connected client" of one plugin backend —
one bb app instance and everything attached to it (the local view plus remote
bb-connect views). It is **not** cross-machine: a separate, independent bb app has
its own backend, bus, and database. In our setup the phone is a bb-connect client
of the desktop-hosted app, which is why the desktop can see and control a call the
phone owns.

Voice input is always the **owner client's microphone**. Another client can mirror
and control the call but cannot become its microphone; to talk from a different
device you start a new call there (exclusivity ends the old one).

## The mobile constraint

When the owner realm is backgrounded on iOS (e.g. the app navigates away), the OS:

- **suspends the microphone** — the uplink dies (the mic track fires `mute` while
  the page is `hidden`),
- **freezes inbound messages** — the realm stops receiving relayed commands,
- **still fires timers occasionally** — so it keeps emitting presence heartbeats.

Left unhandled, this is a one-way zombie: you hear Aide, Aide can't hear you,
every surface shows "live", and no stop reaches the frozen owner.

A webview cannot hold the microphone in the background — only a native app with
background-audio entitlements can, and we run inside bb's webviews. So a
backgrounded call cannot survive on mobile. The plugin therefore does not try to
keep it alive; it **prevents** the backgrounding where it can and **ends cleanly**
(and recoverably) where it can't.

Desktop (Electron) does not suspend the mic on in-app navigation — audio may pause
while the panel is hidden, but the mic isn't suspended and the call resumes — so
the mobile-only paths below don't trigger there.

## Navigation

`bb.sdk.threads.open` is the navigation primitive (bring a thread on screen). Two
things follow from it:

- `start_thread` **also** navigates — its handler does `spawn()` then
  `threads.open()`.
- `threads.open` **delivers to every connected window**, not just the caller — so
  navigating from the phone also moves the desktop.

The plugin handles these per tool (see scenarios). Per-client navigation
targeting is a bb-native gap (see Known limitations).

## Observability

The SDK exposes no client/device id, so we mint our own and stamp it on events and
presence: `clientId` (device), `realmId` (loaded instance), plus a one-time device
descriptor (platform, browser, runtime, raw user-agent) on `client.hello`. Every
event is then attributable to a device and realm — which is how the mobile bugs
were diagnosed. Suspensions log `mic.suspend.teardown {cause}` naming the tool
that triggered them, so a mis-classified navigating tool self-reports.

## Known limitations

- **No background audio service** — a persistent overlay outlives route contents,
  but its window/webview can still be backgrounded by the OS.
- **No per-client navigation targeting** — `threads.open` hits all windows.
  Needed for the "phone is the mic, desktop is the driven screen" handoff model.
