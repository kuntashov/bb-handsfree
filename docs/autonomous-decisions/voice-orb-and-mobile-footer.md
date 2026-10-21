# Handsfree voice orb and mobile footer — autonomous decisions

## Objective and authority

Deliver a plugin-only fix for issue #41, desktop draggable iridescent orb controls, and mobile sidebar-footer controls. The user explicitly requested autonomous decomposition and delegated implementation, verification, and review. No BB core edits, production installation/reload, protected-branch merge, or remote publication are implied. Public issue: https://github.com/swairshah/bb-handsfree/issues/41.

## Decisions

### Repository and compatibility

Question: which source and runtime should define this change?
Evidence: installed v0.1.6 has the crash; upstream main 478ec216a500384b96ddf4df49fc8cf2dec23aa5 reorganizes modules and declares 0.1.7. Installed BB 0.46.1 reports Plugin SDK 0.6.49.
Options: patch installed cache, patch v0.1.6, or work on upstream main.
Choice: isolated clone of upstream main, integration branch `feat/voice-orb-and-mobile-footer`, target SDK 0.6.49. Never edit the installed cache. Verify against the running version's contracts rather than newer BB checkout types.
Consequence: a durable local build can later be installed or submitted upstream; release installation remains a separate explicit action.

### Workflow artifacts

Question: how to represent specification and tickets?
Evidence: to-spec, to-tickets, and implement skills are unavailable; this repository has no configured implementation tracker besides public bug #41.
Choice: reproduce their contracts with delegated specification, independent challenge, local tickets with dependency edges, isolated implementation worktrees, and independent review. Keep durable artifacts under docs/ with the change. Do not create a new tracker/project or publish speculative task issues upstream.
Consequence: all implementation acceptance criteria remain locally reviewable; #41 remains the upstream problem report.

### Visual behavior

Question: what does orb motion represent?
Evidence: user explicitly excludes audio loudness reaction and requests static when voice off, iridescent while enabled.
Choice: animate only from call state, with connecting/muted distinguishable, no analyser or new audio capture; respect reduced-motion preferences. Preserve explicit text/accessible state and start/stop/mute controls.
Consequence: visual changes do not add audio processing or API costs.

### Persistent runtime and presentation

Question: where do bindings and realtime subscriptions live when mobile controls close?
Evidence: BB 0.46.1 unmounts footer disclosure content on close. VoiceAgent already has bind() and bindFallback(); calls require active bindings. App overlays stay mounted outside route contents by plugin generation.
Choice: one persistent appOverlay on all clients maintains route fallback bindings and complete voice realtime subscriptions; only desktop renders the orb. Mobile footer disclosure contains presentation controls only. Composer bind() keeps priority. Preserve existing presence protocol and generation/pagehide teardown; no server session redesign.
Consequence: controls may unmount while calls and tools continue. Initial presence request follows fallback binding, and tests must cover composer transitions and closed disclosure.

### Platform, position, and interaction

Question: how do platform and position resolve without new settings?
Choice: use existing clientDescriptor.mobile. Desktop begins bottom-right with margin and stores a validated normalized position in browser-local storage; clamp restored/dragged position and open controls to viewport on resize. A movement threshold distinguishes dragging from activation. Buttons retain keyboard accessibility and reduced motion disables decorative animation.
Consequence: positions stay local to browser/device. Narrow desktop windows retain desktop controls; mobile keeps native footer placement. No new server preference or configuration command is needed.

### Vocabulary and documentation

Use surface for UI location, realm for JavaScript execution context, owner for WebRTC holder, mirror for remote state, binding for RPC/context and optional composer access, and disclosure for temporary controls. Correct relevant docs that conflate every surface with a separate realm without changing existing cross-client behavior.

### Obsolete thread-list pin recovery

Question: does removing the replacement registration restore the standard list for every saved provider choice?
Evidence: target-host sources fetched under `/tmp/handsfree-host-contract/` (`plugin-replacement-preference.ts`, `plugin-slot-resolvers.ts`, and `threadListProvider.ts`) distinguish automatic selection from an explicit missing provider. Automatic selection or pinned `thread-list/thread-list` uses the standard list when no other replacement is selected; an explicit missing `handsfree/voice-bar` resolves to kind `owner`, which takes the host's missing-placeholder path rather than restoring that list.
Choice: require normal-list verification with automatic or pinned bundled selection. Document one-time recovery for an obsolete pin: `bb settings ui set sidebar.threadListProvider thread-list/thread-list`. Do not run it automatically, migrate preferences, retain a replacement registration, or change BB. The current user already pinned standard.
Consequence: removal fixes the plugin registration, but users retaining the obsolete explicit pin must switch provider once. This supersedes the earlier specification/challenge assumption of automatic recovery for that pin.

### Overlay stacking and verification fidelity

Question: how does the draggable orb remain reachable over normal host chrome?
Evidence: target BB 0.46.1 sidebar uses layer 10; shared host menus/dialogs use layer 50. An actual-CSS browser fixture reproduced the orb becoming covered when dragged onto the sidebar. App-overlay host wrappers do not assign a layer.
Choice: place the pointer-transparent overlay root at layer 40. The same hit-test regression turns green; controls remain reachable, blank areas pass through, and host layer 50 retains precedence. Do not change BB or copy its sidebar.
Consequence: host stacking is an explicit tested integration contract. The harness uses real scoped-CSS host wrappers; its simulated host shell and fake voice states remain distinct from native-device verification.

### Git and build environment

Child workspaces expose Git metadata read-only, so implementers produced verified file changes and the orchestrator made commits/integration. The standalone plugin uses its npm tasks because it has no Turbo configuration. An explicit-workdir shell resolves an older bb 0.44.0 launcher; final artifacts were rebuilt using the absolute current `$BB_CLI`, and metadata confirms BB 0.46.1 / SDK 0.6.49. Final browser acceptance was repeated with those artifacts.
