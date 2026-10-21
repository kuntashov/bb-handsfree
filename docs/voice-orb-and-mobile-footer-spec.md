# Voice orb and mobile footer specification

Status: implemented, independently reviewed, integrated and locally verified. See [verification](./voice-orb-and-mobile-footer-verification.md). Authority: [autonomous decisions](./autonomous-decisions/voice-orb-and-mobile-footer.md). Work starts at upstream `478ec216a500384b96ddf4df49fc8cf2dec23aa5` on `feat/voice-orb-and-mobile-footer`. Related report: [issue #41](https://github.com/swairshah/bb-handsfree/issues/41). Terms: [glossary](../GLOSSARY.md).

## Problem and outcome

Handsfree currently registers an `experimental_threadList` replacement that renders `Original`. This broken integration must disappear. Desktop users get an always-reachable, draggable iridescent orb; mobile users get a host sidebar-footer button that reveals voice controls below the normal thread list. Both control the existing call. The normal BB list, composer, Handsfree page, mobile views, shortcuts, command palette, and CLI/SDK behavior remain available.

## Compatibility and boundaries

- Runtime contract: installed BB **0.46.1**, Plugin SDK **0.6.49**, not types from a newer BB checkout. Pin the development dependency and lockfile to SDK `0.6.49`, replacing `0.4.47`. Set safe minimum manifest engines to `bb: ">=0.46.1"` and `bbPluginSdk: ">=0.6.49"`, so hosts missing the required contracts are not advertised as supported.
- Register one `app.slots.experimental_appOverlay({ id, component })` on every client. It keeps app/router/plugin/realtime contexts and persists across route contents in one plugin frontend generation. The plugin owns its positioning and pointer behavior.
- On `clientDescriptor.mobile` only, register `app.experimental_sidebarFooter.register({ id, kind: "disclosure", label, icon, component })`. The host renders the footer button and mounts the component only while open. Its `dismiss()` hides this disclosure.
- Do not use the older callback-only `sidebarFooterAction` to render reactive controls, register `experimental_threadList`, or render `Original`. Verify the normal list with automatic selection or the bundled provider pinned.
- The user's temporary preference `thread-list/thread-list` is diagnostic state, not a dependency or a setting this implementation should mutate.
- An obsolete explicit `handsfree/voice-bar` pin does **not** automatically recover the standard list: the target host resolves a missing explicit provider to its owner/missing-placeholder path. Document this one-time user recovery command: `bb settings ui set sidebar.threadListProvider thread-list/thread-list`. The current user already pinned that standard provider; do not run the command, migrate preferences, or retain a replacement provider as a workaround.
- All changes stay in this plugin. No installed-cache edits, BB core edits, production install/reload, remote publication, or paid voice calls are part of verification.

Compatibility evidence: installed SDK 0.6.49 declarations at `/home/bb/.bb/manual-plugins/bb-plugin-inline-vis-windows-fix-0.46.1-fix.1/node_modules/@get-bb/plugin-sdk/bundled-types/bb-plugin-sdk-app.d.ts` define overlay props at line 18439, footer disclosure/registration at 19155–19179, and overlay registration at 20391. Parent discovery checked BB tag `desktop-v0.46.1`: `PluginSidebarFooterItems.tsx` line 139 unmounts a closed disclosure, `PluginAppOverlays.tsx` mounts outside route content, and `plugin-sdk-hooks.ts` line 331 supplies route context. The newer BB checkout uses SDK 0.6.65 and is not this feature's contract.

## User stories and acceptance criteria

### Always-reachable voice controls

As a user on a thread, New thread screen, settings, or another plugin page, I can reach Handsfree without opening a composer first.

1. A persistent runtime installs a **complete** fallback binding: `rpc`, route `threadId`/`projectId` (null where unavailable), `onNewThreadScreen: false`, and `openNewThread` through the supported sidebar action. It supplies no fictitious composer. A mounted New thread composer supplies its richer project and `onNewThreadScreen` context as today.
2. Existing `bind()` composer sources outrank every `bindFallback()` source. Rebinding on route changes and unregistering an older composer cannot overwrite a newer composer; when the last composer unmounts, the current fallback remains usable. The Handsfree page's fallback retains its existing role without defeating composer priority.
3. The persistent runtime owns the complete voice subscription set below. Remove overlapping session-control subscriptions and mount-time presence queries from both `AideVoiceButton` and `SessionsPanel`; moving only some subscriptions leaves duplicate notices/commands or cold-route gaps. Presentation surfaces may subscribe to the local store. Session-history `aide-log` subscriptions remain page-specific.

   | Channel | Existing operation to retain |
   | --- | --- |
   | `voice-call` | Validate nonce, then `onCallStarted` for exclusivity/stop |
   | `voice-mute` | Validate boolean, then `setMuted` for CLI control |
   | `voice-presence` | `ingestPresence` |
   | `voice-command` | `applyVoiceCommand` |
   | `voice-presence-query` | `answerPresenceQuery` |
   | `aide-thread-event` | Validate notice fields, then `enqueueThreadEvent` |

4. Initial `requestPresence()` runs **after** a usable fallback binding is installed. Starting on a cold non-composer route can reach RPC and microphone startup; catching up to a remote call works without a composer or open disclosure. Keep shortcut synchronization effective on those routes too.
5. Closing either disclosure, hiding the mobile sidebar, changing routes, or unmounting a composer does not itself stop a call. Existing frontend-generation abort/disposal and `pagehide` teardown still release the owned call. Do not attach `stop()` to presentation cleanup.
6. Owner/mirror handling, call nonces, heartbeat/expiry, authoritative remote stop, mic suspension, logging, tool dispatch, and server voice architecture retain their existing contracts. Surfaces sharing a loaded module share its singleton; separate windows/webviews may mirror each other. No call is transferred merely because controls open elsewhere.
7. Voice tools retain current local context rules, including the visible mobile workspace taking precedence when appropriate and refusing draft edits into an unrelated or absent composer. Fallback context cannot manufacture a draft or silently navigate to obtain one.
8. Mounting the runtime or opening controls while idle does not request microphone access, construct a voice connection, or call the paid voice API. Only an explicit Start or an existing user start shortcut can begin a call.

### Mobile sidebar footer

As a mobile user, I can open the normal sidebar and control voice below its normal thread list.

1. Use existing `clientDescriptor.mobile`, including its iPad behavior. A narrow desktop window remains desktop; viewport width does not decide the surface.
2. The host footer contains a labelled Handsfree icon button. Activating it opens a small disclosure with current state and the applicable start, stop/cancel, and mute/unmute buttons. A static host button label is acceptable; the open content is reactive.
3. The native list keeps its normal provider, scrolling, selection, and navigation. There is no replacement list or voice bar above it.
4. Disclosure content is presentation only: reads the singleton store and calls existing surface-control methods. Open/close cycles cannot acquire/release the runtime binding or the realtime subscriptions. Close during a mocked live call, deliver a remote mute/stop or notice while closed, and reopen: state and tool context must remain correct.
5. Desktop does not receive this mobile footer registration, and mobile renders no floating orb. Existing mobile companion views and their presenter registration still work.

### Desktop orb and interaction

As a desktop user, I can move an always-visible voice orb out of my way and click it to reveal controls.

1. Render a compact circular orb, initially bottom-right with an edge margin. Use **56 CSS px diameter, 16 px preferred margin, and 6 px drag threshold** as implementation defaults. Reduce the margin or bound control dimensions when the viewport cannot fit them; do not enlarge the document or lose the trigger.
2. Clicking or tapping the orb reveals/hides an anchored control disclosure; opening it never starts or stops a call. Keep the orb reachable when the disclosure is open. The transparent overlay root lets underlying BB controls receive clicks and scrolling; only the orb and open controls intercept input.
3. Primary-pointer movement strictly beyond 6 px from the initial point is a drag. Capture that pointer, preserve the initial pointer offset, and clamp movement. Pointer release after a drag persists position and cannot also activate the disclosure. Below threshold, release behaves as activation. Ignore non-primary buttons and other pointer IDs.
4. `pointercancel` or unexpected lost capture ends the gesture without activation, restores the pre-gesture position, and does not persist a partial drag. Release capture/listeners on completion and unmount. Dragging is available on the orb, never on its action buttons.
5. Store a versioned normalized position locally, e.g. `{ version: 1, x, y }` with finite numeric `x` and `y` in `[0, 1]`. Coordinates describe the fraction of available travel after accounting for orb size and margins, not raw screen coordinates. Use a Handsfree-specific browser-local key; do not add server settings or RPCs.
6. Missing data, invalid JSON, null/array/wrong-version payloads, non-numeric or non-finite/out-of-range coordinates restore the default position. Guard storage access and writes; blocked storage leaves a fully usable in-memory position. Do not migrate unrelated keys.
7. Clamp restored and dragged geometry on mount and viewport resize. Recompute from normalized coordinates for the new viewport; zero available travel must not divide by zero. Keep the whole trigger reachable and place/flip/clamp the open disclosure independently so its buttons remain visible. A panel larger than the viewport must use bounded dimensions and internal scrolling.

### States, appearance, and access

The existing state model is `idle | connecting | live | muted`; errors are feedback, not a new persisted call phase.

| Effective state | Orb and status | Disclosure actions |
| --- | --- | --- |
| Idle/off | Static iridescent appearance; “Voice off” | Start |
| Connecting | Distinct pending treatment and “Connecting…” | Cancel/Stop; no duplicate start, no mute |
| Live | Continuous gentle iridescent animation; “Connected” | Mute, Stop |
| Muted | Active iridescence with distinct muted icon/text; never imply voice is off | Unmute, Stop |
| Owner mic suspended | Explicit “Mic paused” over connected wording | Applicable mute/unmute and Stop |
| Failure/ended | Existing error/toast feedback; actual state returns to idle on terminal failure | Start becomes available again |

1. Animation derives from coarse call state, including mirrored state. It does not sample amplitude or require audio activity. Existing data-channel activity may supply honest text; a mirror must not claim local speaking or microphone health it cannot observe. Muting does not mean assistant playback has stopped.
2. Use layered gradients/highlights and colors derived from host theme variables/classes. Do not hard-code palette colors, create a theme, add CSS scope infrastructure, or alter host selectors. Keep plugin-specific selectors in existing CSS. Light/dark/custom palettes must retain visible boundaries, status text, and focus rings.
3. `prefers-reduced-motion: reduce` removes decorative continuous motion and pulsing on the new UI while retaining all state distinctions and actions. Idle is always static.
4. The trigger is a focusable labelled button with `aria-expanded` and `aria-controls`. Enter/Space opens it; controls have explicit Start/Stop/Mute/Unmute labels. Escape closes and returns focus to the trigger. Outside dismissal does not change call state. The host owns mobile disclosure keyboard/dismissal behavior; its content uses ordinary labelled buttons.
5. Provide visible focus and logical tab order. Essential actions never require dragging or hover; keyboard repositioning is outside scope. State, including “Mic paused”, must be understandable through text/icons and accessible names, not color or animation alone. Preserve existing global shortcuts and command-palette actions.
6. Permission denial, unavailable microphone, connection failure, and playback failure retain existing feedback; the orb/disclosure may not continue to advertise an established call after terminal teardown. Do not introduce a second error store, automatic voice retry, or additional audio capture.

## Verification and seams

Use the repository's npm workflow, not Turbo. Parent established a baseline of 82 passing tests and a passing typecheck after `npm ci`; this specification stage does not change code or rerun that baseline.

- **Registration:** load the actual app through SDK app testing/bundling for desktop and mobile. Assert one persistent overlay in both, mobile-only footer disclosure, no thread-list registration, and preserved composer/page/mobile-view registrations. Verify the standard list with automatic selection or pinned `thread-list/thread-list`; document the one-time recovery command for an obsolete `handsfree/voice-bar` pin rather than claiming automatic fallback. Verify with target 0.6.49 types/runtime contracts; a green check against 0.4.47 alone is insufficient evidence.
- **Runtime lifecycle:** render with stub RPC/realtime and a fake agent/media boundary. Assert binding precedes initial presence query; idle mount/open acquires no mic and starts no voice API request; closed mobile controls and routes without composers still receive all six channels; composer mount/unmount/context changes retain priority; duplicate surface mounts do not duplicate global notice or command processing. No paid call is needed.
- **Call controls:** simulate local and mirrored connecting/live/muted/idle plus mic-suspended state. Assert exact existing control methods, no call on disclosure opening/closing, stop/cancel distinct from mute, and preserved CLI `voice-call`/`voice-mute` delivery. Use mocked media to exercise permission/connection failure and teardown when affected.
- **Position and events:** test geometry/storage parsing as a small pure seam; test actual pointer activation versus drag, cancellation/lost capture, persistence/remount, resize/tiny viewport bounds, and storage failure. UI tests must assert observable behavior, not duplicate formulas.
- **Access and appearance:** keyboard open/tab/action/Escape with focus restoration, accessible mic-paused state, reduced motion, click/scroll pass-through outside orb/panel, and desktop/mobile separation. Browser smoke checks use mocked call state and cover light/dark themes, narrow desktop, short-viewport internal control scrolling, mobile sidebar scrolling, and footer close/reopen. Capture useful screenshots without production install/reload.
- **Integration:** run `npm test`, `npm run typecheck`, and `bb plugin build` for the final local source. Preserve history, mobile views, context/tool tests, CLI registrations, and generation teardown. Build in an allowed temporary/local output location. Record commands/results and any unperformed live-audio check honestly.

An SDK/browser harness proves registration and plugin behavior, not actual host footer placement or mobile OS background/suspension behavior. Report these boundaries explicitly. Host source evidence can support placement/lifecycle expectations; do not label simulated screenshots or mocked media as an installed-host or real-device verification.

## Exclusions and completion

No audio analyser, amplitude reaction, new recording path, server session redesign, call transfer/background service, new settings, new list provider, configurable orb system, unrelated refactor, new code comments, production change, or upstream publication. Update README and relevant architecture/scenario docs to describe these entry points and correct the surface/realm conflation. No ADR or additional tracker is needed; [two local tickets](./voice-orb-and-mobile-footer-tickets.md) carry implementation and verification.
